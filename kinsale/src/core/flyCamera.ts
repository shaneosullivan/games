import type {Whereabouts} from "./placeLink";
import type {Way} from "../render/distant";
import * as THREE from "three";
import {Reading, plaques} from "../world/plaques";
import {
  BALLOON,
  BLAST,
  BIKES,
  BENCH,
  READS,
  BESIDE,
  BARRIER,
  BUMP,
  CANNON,
  CLIMB,
  CUDDLE,
  DIVE,
  ERRAND,
  FLY,
  FOLLOW,
  GRAIN,
  HALT,
  HOP,
  HORSES,
  KART,
  LAUNCH,
  LUCKY,
  MOUNTED,
  PERSON,
  RAMP,
  RALLY,
  ROAD_GRAPH,
  SAILING,
  SKID,
  SKIM,
  SWIM,
  SWIMS,
  TREMOR,
  VIEW,
  DOGS,
  WINGS,
  FAIR,
  SHEEP,
} from "../config";
import type {Stand} from "../config";
import type {Balloon} from "../balloon/balloon";
import type {Deck} from "../sailing/deck";
import type {Vessel} from "../sailing/vessel";
import type {Ride} from "../fair/ride";
import type {Machine} from "../kart/physics";
import type {Doing, Landing} from "../person/person";
import {hollowAt} from "../render/air";
import {Bounds, toEdge} from "../world/forceField";
import {Glider, Solids} from "../world/solids";
import {chimneys} from "../world/chimneys";
import {bars} from "../world/bars";
import {InTheWay, jumpable, lowWalls, overHedge} from "../world/lowWalls";
import {seats} from "../world/seats";
import {type Out, slides, soft} from "../world/slides";
import {bushes, stems} from "../world/stems";
import {Climber} from "./climber";
import {afloat, findRoute, longRoute} from "./route";
import type {RoadGraph} from "./roadGraph";
import type {Spot} from "./route";
import type {StickInput} from "../../../shared/touchControls";
import type {Speed} from "./speeds";

/** How long a hop takes to come down, going up at `up` and with this far to
 *  fall, metres. */
function fallTime(up: number, high: number): number {
  const pull = HOP.gravity;
  return (up + Math.sqrt(Math.max(0, up * up + 2 * pull * high))) / pull;
}

/** A flight to a place that was tapped. */
interface Swoop {
  from: THREE.Vector3;
  to: THREE.Vector3;
  target: THREE.Vector3;
  /** What they face as they arrive, which may be a little past it. */
  look: THREE.Vector3;
  t: number;
  seconds: number;
  rise: number;
  swing: number;
  yaw: number;
  pitch: number;
  /** How far above its path it has to be at each part of the way, to be
   *  over the roofs. */
  over: Float32Array;
  /** How much of the first of those it has climbed, from 0 to 1. */
  lifted: number;
  /** It is already going fast when it starts: see `comeIn`. */
  falling: boolean;
  /** It ends on their feet, facing this way, and not in the air. */
  lands?: number;
  /** It ends just as they were there, who left a note for them. */
  then?: Whereabouts;
}

/** Somewhere they were sent on foot, by a double tap from the ground: first
 *  looking for the way, and then running it. */
interface Errand {
  to: THREE.Vector3;
  /** Hands over the way a stretch at a time, and then says whether it got
   *  there: see `longRoute`. */
  search: Generator<Array<Spot> | undefined, boolean> | null;
  way: Array<Spot>;
  /** Seconds spent looking for it. */
  waited: number;
  /** The corner they are running to. */
  next: number;
  /** The nearest they have been to it, and seconds since they got nearer. */
  best: number;
  idle: number;
  /** Caught on the corner of a wall, and being let past it. */
  slips: boolean;
  /** How many times it has been looked for again. */
  again: number;
}

/** A low flight to somewhere that cannot be run to. */
interface Skim {
  from: THREE.Vector3;
  to: THREE.Vector3;
  long: number;
  /** The height of their eyes, all the way along. */
  high: Float32Array;
  gone: number;
  speed: number;
  most: number;
  /** How they are to touch down and slide to a stop on the place, if there is
   *  room to. */
  land: Landfall | null;
}

/** Coming down at a run: how far along, on to what height, and how fast. */
interface Landfall {
  at: number;
  floor: number;
  fast: number;
}

/** The same angle, as the shorter way round. */
const angle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** What there is to stand on. */
export interface Footing {
  /** The ground, or the road over it; and well under the water where there
   *  is only water. */
  ground(x: number, z: number): number;
  /** The highest pier or bridge there that is no higher than `most`. */
  deck(x: number, z: number, most: number): number;
  /** What would fly up if somebody came down hard there. */
  underfoot(x: number, z: number, floor: number): "dust" | "grass";
  /** Whether it is somewhere made for running on. */
  track(x: number, z: number): boolean;
}

const peek = new THREE.Euler();
const lies = new THREE.Euler();
const laid = new THREE.Quaternion();

/** Something with a wheel and pedals, that somebody is sat in. */
export interface Driven {
  /** Moves it there at once, standing still. */
  put(x: number, y: number, z: number, yaw: number): void;
  /** Whether it could be driven over there at all. */
  goes(x: number, y: number, z: number): boolean;
  readonly at: THREE.Vector3;
  readonly velocity: THREE.Vector3;
  readonly yaw: number;
  /** Its numbers, and how it lies. */
  readonly spec: Machine;
  readonly frame: THREE.Quaternion;
  /** One frame: the steering, left being more than nothing, and the pedals,
   *  from -1 to 1 or null if they are being kept where they are, and whether
   *  the handbrake is pulled. False once they are to
   *  get out. */
  go(turn: number, pedals: number | null, lever: boolean, dt: number): boolean;
}

const probeTo = new THREE.Vector3();

/** How much bigger than life somebody so far over the ground is drawn, and
 *  whatever they are riding: see FOLLOW.grow. */
export function drawnSize(above: number): number {
  const near = VIEW.near + Math.max(0, above) * VIEW.nearPerMetre;
  return Math.max(1, near * FOLLOW.grow);
}

/**
 * Looking round the town: a person you steer, and a camera that keeps behind
 * them. `position` is their eyes, whatever they are doing; where the camera
 * goes is worked out from that, last of all, every time.
 *
 * On the ground they walk and run, and in the water they swim. The up button
 * takes them off it, and then they fly, like a small, patient drone, until
 * they are brought down again.
 *
 * The stick moves them over the ground the way it is facing, a drag anywhere
 * else looks round, a pinch brings the camera nearer or further, and two
 * buttons go up and down. With a mouse, a drag with Shift held slides over the ground instead of
 * turning. Flying is faster the higher it is, so that a hop along the quay
 * and a sweep out to the forts are both a few seconds on the stick.
 *
 * All that is without gravity. With it nobody flies: the up button jumps,
 * they fall off what they walk off and slide down steep roofs, and whatever
 * they push straight up against they climb.
 */
export class FlyCamera {
  readonly position = new THREE.Vector3();
  /** Radians anticlockwise from north (looking down -z), and up from level. */
  yaw = 0;
  pitch = 0;
  /** -1, 0 or 1: what the up and down buttons are asking for. */
  get lift(): number {
    return this.lifting;
  }
  set lift(lift: number) {
    if (lift > 0 && this.lifting <= 0) {
      this.pressUp();
    }
    this.lifting = lift;
  }
  private lifting = 0;
  /** When up was last pressed, milliseconds; whether it has just been pressed
   *  twice over; and whether what came of that is still going, held or not. */
  private pressedAt = -Infinity;
  private twice = false;
  private whole = false;
  /** What the person is doing, for whoever draws them. */
  readonly doing: Doing = {
    feet: new THREE.Vector3(),
    size: 1,
    way: "air",
    velocity: new THREE.Vector3(),
    yaw: 0,
    dive: 0,
    stoop: 0,
    wall: 0,
    soar: 0,
    landed: Infinity,
    ready: false,
    launch: 0,
    hop: 0,
    sprint: 0,
    pace: 0,
    skid: false,
    skim: 0,
    surge: 0,
    stir: 0,
    tuck: 0,
    header: {much: 0, over: 0, bent: 0},
    brake: 0,
    climbed: 0,
    slip: 0,
    slope: 0,
    falls: false,
    cuddle: false,
    pets: false,
    bench: null,
    tremor: {
      at: new THREE.Vector3(),
      lean: new THREE.Vector2(),
      on: "dust",
      power: 0,
    },
  };
  /** Told when they come down out of a dive, or go up off one knee. */
  onBang: (bang: Landing, leaving: boolean) => void = () => {};
  /** Told when they go up in the same way from the middle of the air. */
  onRush: () => void = () => {};
  /** Told when they jump out of the water, and when they are back in it. */
  onSplash: (at: THREE.Vector3, power: number) => void = () => {};
  /** They have come out of the bottom of the grain, and how high the ground is. */
  onSift: (from: THREE.Vector3, ground: number) => void = () => {};
  /** Told when they ask to go somewhere beyond the edge of the map, with where
   *  the way there goes through it. */
  onEdge: (at: THREE.Vector3) => void = () => {};
  /** Where the edge is. They are always stopped a little short of it. */
  bounds: Bounds = {
    x0: -Infinity,
    z0: -Infinity,
    x1: Infinity,
    z1: Infinity,
  };
  /** Too close to the camera to be drawn. */
  tooClose = false;
  /** Set while somebody is choosing what they look like. They turn round to
   *  be looked at, and nothing else is steered. */
  dressing = false;
  /** There is nobody to be seen, so the camera does not come round to look. */
  bare = false;
  /** Set to keep them on the spot, on their marks. */
  hold = false;
  /** Set while they are on a horse. It is still their feet that `doing` tells
   *  of, or they would be: the horse's are there instead. */
  riding = false;
  private winged = false;
  /** How fast a horse is to go, as picked. */
  gait: Speed = "fast";
  /** How fast a horse goes at once and builds up to instead of that, while
   *  there is a race or a round of jumps on. There they jump when they are told
   *  to and not by themselves, and are steered as the kart is, by so many
   *  radians a second: a push that is held goes straight on, and nobody could
   *  get round a bend like that. */
  paces: {
    readonly ride: number;
    readonly builds: number;
    readonly turns: number;
  } | null = null;
  /** Keeps them inside of something, if it is set. */
  rails: ((at: THREE.Vector3) => void) | null = null;
  /** Set while they are at the wheel of something. */
  driven: Driven | null = null;
  /** The balloon they are up in, or null; and how far the camera has gone out
   *  to see all of it, from 0 to 1. */
  floats: Balloon | null = null;
  /** And the boat that they are steering. */
  sails: Vessel | null = null;
  /** Or the one that they are on, with somebody else at the wheel. */
  crews: Deck | null = null;
  /** What they are on at the fair; and where there is to get off it. */
  rides: Ride | null = null;
  besideRide: (what: Ride) => ReadonlyArray<readonly [number, number]> =
    () => [];
  private looked = false;
  private readonly tipped = new THREE.Quaternion();
  private outs: number = BALLOON.camera.near;
  private wide = 0;
  private higher = 0;
  /** Looking out of it, from the driver's seat, and not at it. */
  cockpit = false;
  /** What was last driven, for where the camera goes: it is eased back from
   *  there once they are out. */
  private seenFrom: Machine = KART;
  private glance = 0;
  /** Set from outside: the top of a balloon that is lying there. */
  cloth: (x: number, z: number) => number = () => -Infinity;
  /** Its handbrake is being pulled. */
  handbrake = false;
  /** And what else it has to be driven with besides the stick, if it has:
   *  ui/carControls.ts. */
  wheel: {readonly turn: number; readonly pedals: number} = {
    turn: 0,
    pedals: 0,
  };
  /** How much of the camera's way of going with it there is, 0 to 1. */
  private driving = 0;
  /** Whether the camera would be looking at the back of something there. */
  hidden: (at: THREE.Vector3) => boolean = () => false;
  /** How far up the camera has come for that; how far it still has to go to
   *  catch up with somebody who has just got up or down; and whether up is
   *  being pressed. */
  private high = 0;
  private readonly lag = new THREE.Vector3();
  private springing = false;
  /** Whether they are held down by it: see CLIMB in config.ts. */
  gravity = false;
  private readonly climber: Climber;
  /** Seconds they have been pushing at the wall in front of them; and how far
   *  they are drawn nearer to one than their eyes are kept, metres. */
  private against = 0;
  private readonly cling = new THREE.Vector2();
  /** Sliding down a roof, how fast each way, metres a second; and how long
   *  they have stood on one. */
  private slip: THREE.Vector2 | null = null;
  /** Down is held, where there is a slope to go down. */
  private sits = false;
  private stood = 0;
  /** Up on top of a post or a tree, where there is not much room: they stay
   *  put until the stick is let go of and pushed again. */
  private perched = false;
  /** In the middle of a hero's leap: up off one knee, and down on to it. */
  private hero = false;
  /** Seconds they knelt for it. */
  private charged = 0;
  /** Where that is to come down, if a place was tapped for it: from where, to
   *  where, and how far through its time in the air it is. */
  private aimed: {from: THREE.Vector3; to: THREE.Vector3; t: number} | null =
    null;
  /** Seconds since they were last ready to go up off one knee. */
  private readied = Infinity;
  /** They have knelt for long enough, and up is all it waits for. */
  get primed(): boolean {
    return this.knelt < LAUNCH.within && this.charged >= LAUNCH.charge;
  }

  /** How steep the ramp is that they are going up, if they are on one, and was
   *  a step ago; how much
   *  slower they are over the map for it; and whether they have been shot off
   *  the top of it. */
  private steep = 0;
  private steeper = 0;
  private slowed = 1;
  private shot = false;
  /** On their feet, or falling back on to them; and how fast they fall. */
  private standing = false;
  private falling = 0;
  /** What is under their feet is the top of a garden wall. */
  private onWall = false;
  /** There was something under their feet the last time. */
  private grounded = false;
  /** How long the down button has been held, seconds; whether that is long
   *  enough; how far over them the camera has come for it, 0 to 1; and
   *  seconds since they hit the water, if they did. */
  private sinking = 0;
  /** How far down in the grain they are, metres: see GRAIN. */
  sunk = 0;
  /** The cat is at their legs, so down is to sit with it; seconds that the
   *  camera has been going round to see; and up is still held from getting up. */
  wanted = false;
  /** A dog is jumping about there, so down is to pet it: where it is. */
  eager: THREE.Vector3 | null = null;
  private turning = 0;
  private gettingUp = false;
  /** Seconds they have stood by a bench; and they have only just got up. */
  private waits = 0;
  private rested = false;
  private seated = 0;
  /** Where they are sat, from where they stood; and how far over that the
   *  camera looks. */
  private readonly lookAt = new THREE.Vector2();
  private lookUp = 0;
  private diving = false;
  private overhead = 0;
  /** Everything nearer than this is drawn in full, metres, and not as it is
   *  from far off: render/distant.ts. Sent further than that, they are seen
   *  from over the top of them as they set off, while all that will be near is
   *  made so, and none of it is seen to change. */
  sharp = Infinity;
  /** The flight that is so for; whether the camera is still on its way up
   *  there, and how far up it is, 0 to 1; and the way that they are to go, once
   *  all along it is near. */
  private flight: Swoop | Skim | null = null;
  private surveys = false;
  private surveyed = 0;
  private way: Way | null = null;
  private wet = Infinity;
  /** Where that was, and how big a splash. */
  private readonly struck = {x: 0, z: 0, power: 1};
  /** Seconds since they were down on one knee with the button held, and
   *  since they went up from it, or Infinity once that is over. */
  private knelt = Infinity;
  private launched = Infinity;
  /** Whether up is being pressed. */
  private rising = false;
  /** How long they have been down there, seconds. */
  private waited = 0;
  /** And how long it has been held while they swim. */
  private stirred = 0;
  /** Seconds since they went up out of the water with a bang, and how far the
   *  camera has gone over to look down at what that did, 0 to 1. */
  private blown = Infinity;
  private looksDown = 0;
  /** How far towards being looked at they are, 0 to 1, and which way they
   *  have been spun round to be. */
  private dressed = 0;
  private spin = 0;
  /** How far behind them the camera is, as a share of all it might be. */
  private reach = 1;
  /** While the camera swings round behind them: how fast; which way the stick
   *  is pushed; and how far the view has swung since it was. See `swing`. */
  private swinging = 0;
  private pushed: number | null = null;
  private swung = 0;
  /** The height of their eyes as the camera follows it: without the jolts. */
  private eased = 0;
  private readonly from = new THREE.Vector3();

  readonly velocity = new THREE.Vector3();
  /** Where it was last known to be clear of everything. */
  private readonly was = new THREE.Vector3();
  private readonly glider: Glider;
  private readonly held = new Set<string>();
  /** The fingers on the glass and not on the stick, in the order they came:
   *  one turns the head, and two pinch. */
  private readonly fingers = new Map<number, {x: number; y: number}>();
  /** How much further off the camera is than usual, as pinched; and as it is
   *  just now, on its way there. */
  private zoomed = 1;
  private zooming = 1;
  /** While pinching with nobody there: the way to what is between the fingers,
   *  and how far. */
  private pinch: {ray: THREE.Vector3; far: number} | null = null;
  /** While dragging with Shift held: how far off the thing taken hold of is. */
  private grabbed: number | null = null;
  private roll = 0;
  /** The touch that is down, if it might yet be a tap; and the last tap. */
  private pressed: {id: number; x: number; y: number} | null = null;
  /** Stood in front of something to read it, and not moved yet. */
  private reads = false;
  /** Told when a plaque is tapped. */
  onRead: ((what: Reading) => void) | null = null;
  /** Told of a tap before that, and says whether it was for one of the scrolls
   *  of a tour. `wall` is how far off the ground or a roof is that way. */
  onTap: (
    eye: THREE.Vector3,
    ray: THREE.Vector3,
    wall: () => number,
  ) => boolean = () => false;
  private lastTap: {x: number; y: number; t: number} | null = null;
  private swoop: Swoop | null = null;
  /** Just down from one that was to end on their feet: the way to face. */
  private arrived: number | null = null;
  private errand: Errand | null = null;
  /** For finding the way somewhere far off. */
  roads: RoadGraph | null = null;
  private skimming: Skim | null = null;
  /** What `goal` last said. */
  private bound: THREE.Vector3 | null = null;
  /** Seconds since they were told to stop in the middle of a flight, while
   *  they are doing so; where they have been told to go instead, if they
   *  have; how hard it is pulling at them; and how fast their legs swing. */
  private halting: number | null = null;
  private instead: THREE.Vector3 | null = null;
  private pull = 0;
  private legsGo = 0;
  /** Going over a wall: how fast up, and how quickly that goes. */
  private hop: {up: number; pull: number} | null = null;
  /** That was up out of the water, and they are not down yet. */
  private leapt = false;
  /** Of a leap out of the water: how fast it began, whether their hands are
   *  back in it, and seconds since the rest of them was; and how far down they
   *  are for having dived. */
  private sprang = 0;
  private handsIn = false;
  private headIn = Infinity;
  private dips = 0;
  /** Sliding to a stop: which way, how fast still, how quickly that goes, and
   *  for how long it has. */
  private slide: {
    x: number;
    z: number;
    fast: number;
    brake: number;
    since: number;
    still: number;
  } | null = null;
  /** How much further back the camera is while they go somewhere by
   *  themselves: 1 is as far again. */
  private drawn = 0;
  /** How far it has dropped to look up at them, 0 to 1. */
  private lowered = 0;
  /** And how far it is up instead, to look over a hedge. */
  private raised = 0;

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly stick: StickInput & {
      inZone(x: number, y: number): boolean;
    },
    private readonly groundAt: (x: number, z: number) => number,
    private readonly solids: Solids,
    private readonly footing: Footing,
    private readonly surface: HTMLElement,
  ) {
    this.glider = new Glider(solids);
    this.climber = new Climber(solids, this.glider, {
      under: (x, z, y) => this.under(x, z, y),
      deck: (x, z, most) => footing.deck(x, z, most),
    });
    surface.addEventListener("pointerdown", this.onDown);
    window.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onUp);
    window.addEventListener("keydown", e => {
      const key = e.key.toLowerCase();
      if ((key === "e" || key === " ") && !this.held.has(key)) {
        this.pressUp();
      }
      this.held.add(key);
    });
    window.addEventListener("keyup", e =>
      this.held.delete(e.key.toLowerCase()),
    );
    // Safari would otherwise zoom the page as well.
    document.addEventListener("gesturestart", e => e.preventDefault());
    // A zoom for a mouse. A pinch on a touchpad comes as one of these too,
    // with the control key said to be down.
    surface.addEventListener(
      "wheel",
      e => {
        e.preventDefault();
        if (this.dressing) {
          return;
        }
        if (e.ctrlKey) {
          this.swoop = null;
          this.pinch = this.startPinch(e.clientX, e.clientY);
          this.zoom(Math.exp(-e.deltaY * FLY.pinchPad));
          this.pinch = null;
          return;
        }
        const forward = this.forward(new THREE.Vector3());
        this.position.addScaledVector(
          forward,
          -e.deltaY * 0.004 * this.speed(),
        );
      },
      {passive: false},
    );
  }

  /** Put the camera somewhere, looking from there at a point, with the person
   *  in front of it. */
  lookFrom(
    x: number,
    y: number,
    z: number,
    atX: number,
    atY: number,
    atZ: number,
  ): void {
    this.riding = false;
    this.driven = null;
    this.floats = null;
    this.leaveRide();
    this.velocity.set(0, 0, 0);
    this.swoop = null;
    this.stopErrand();
    this.standing = false;
    this.climber.letGo();
    this.slip = null;
    this.hero = false;
    const dx = atX - x;
    const dy = atY - y;
    const dz = atZ - z;
    this.yaw = Math.atan2(-dx, -dz);
    this.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    this.position.set(x, y, z);
    const size = this.size();
    this.position.addScaledVector(
      this.forward(new THREE.Vector3()),
      FOLLOW.back * size,
    );
    this.position.y -= FOLLOW.up * size;
    this.glider.settle(this.position, this.radius());
    this.was.copy(this.position);
    this.from.copy(this.position);
    this.eased = this.position.y;
    this.reach = 1;
    this.doing.yaw = this.yaw;
  }

  /** How much bigger than life the person is drawn: see FOLLOW.grow. */
  /** The same rectangle, less `by` all round. */
  private within(by: number): Bounds {
    const {x0, z0, x1, z1} = this.bounds;
    return {x0: x0 + by, z0: z0 + by, x1: x1 - by, z1: z1 - by};
  }

  /** Slower and slower towards the edge, and not at all beyond it. */
  private brake(): void {
    const {position, velocity} = this;
    const {x0, z0, x1, z1} = this.within(BARRIER.short * this.size());
    const k = BARRIER.brake;
    velocity.x = Math.min(velocity.x, Math.max(0, (x1 - position.x) * k));
    velocity.x = Math.max(velocity.x, Math.min(0, (x0 - position.x) * k));
    velocity.z = Math.min(velocity.z, Math.max(0, (z1 - position.z) * k));
    velocity.z = Math.max(velocity.z, Math.min(0, (z0 - position.z) * k));
  }

  /** However they were moved, they are kept inside. */
  private keepIn(): void {
    const {position} = this;
    const {x0, z0, x1, z1} = this.within(BARRIER.short * this.size());
    position.x = THREE.MathUtils.clamp(position.x, x0, x1);
    position.z = THREE.MathUtils.clamp(position.z, z0, z1);
  }

  private size(): number {
    const above =
      this.position.y -
      Math.max(0, this.groundAt(this.position.x, this.position.z));
    return drawnSize(above);
  }

  /** The height of whatever they would stand on where they are, or of the
   *  bottom of their feet if they were afloat. */
  private floor(): number {
    // Falling fast, by where they were: or they would be past a roof, and in
    // the room under it, before it had been seen to be there.
    const y = this.diving
      ? Math.max(this.position.y, this.from.y)
      : this.position.y;
    const {x, z} = this.position;
    const floor = this.under(x, z, y);
    // Along the top of a garden wall. A horse only goes over one, as they do
    // themselves if they have been sent somewhere.
    const top =
      this.riding || this.driven || this.errand
        ? -Infinity
        : lowWalls.topAt(x, z, y - FLY.eyeHeight + HOP.top.under, HOP.top.wide);
    this.onWall = top > floor;
    return Math.max(floor, top);
  }

  /** The same for anywhere, with their eyes at a height of `y`. */
  private under(x: number, z: number, y: number): number {
    const feet = y - FLY.eyeHeight;
    let floor = Math.max(PERSON.floats, this.footing.ground(x, z));
    const most = feet + (feet < -0.3 ? PERSON.climbOut : PERSON.step);
    floor = Math.max(floor, this.footing.deck(x, z, most));
    const cloth = this.cloth(x, z);
    floor = cloth < most ? Math.max(floor, cloth) : floor;
    // A roof is one if they are over it, and a wall if they are not. The ball
    // that keeps them out of walls would hold them just clear of it.
    const roof = this.solids.topNear(x, z, 0.01);
    if (this.gravity) {
      floor = Math.max(floor, stems.topAt(x, z, feet + PERSON.step));
    }
    return roof < y - BUMP.closest + 0.1 ? Math.max(floor, roof) : floor;
  }

  /** What they are riding can fly, and is not in a race; and it is in the air
   *  now. */
  private get flies(): boolean {
    return this.riding && this.winged && !this.paces;
  }
  /** How long it has been on its way down with ▼ held, seconds, and whether that
   *  is a dive: see WINGS.dive. */
  private stoops = 0;
  private stooping = false;
  /** The wall it is running along: which way is out from it, which way along it
   *  is going, and whether the view is still coming round. */
  private runs: {
    x: number;
    z: number;
    way: 1 | -1;
    turning: boolean;
  } | null = null;
  /** Seconds since it let go of one; and how far its feet, and then the
   *  camera, are from where they would be. */
  private ranFor = Infinity;
  private readonly aside = new THREE.Vector3();
  private readonly outward = new THREE.Vector2();
  /** How long ▲ has been held up there, seconds: see WINGS.soar. */
  private soars = 0;
  /** Seconds since it dived into the water. */
  private ducked = Infinity;
  get winging(): boolean {
    return this.flies && !this.standing;
  }

  /** Up on a horse that is stood there, or something `winged`. */
  mount(x: number, z: number, yaw: number, winged = false): void {
    const {position} = this;
    this.winged = winged;
    this.stopErrand();
    this.swoop = null;
    this.slide = this.hop = null;
    this.slip = null;
    this.climber.letGo();
    this.velocity.set(0, 0, 0);
    this.moveTo(x, z);
    this.doing.yaw = yaw;
    this.standing = this.grounded = this.riding = true;
    this.was.copy(position);
  }

  /** In behind the wheel of something. */
  drive(what: Driven): void {
    this.cockpit = false;
    this.mount(what.at.x, what.at.z, what.yaw);
    this.riding = false;
    this.driven = what;
  }

  /** In over the side of a balloon's basket. */
  float(what: Balloon): void {
    this.mount(what.at.x, what.at.z, this.doing.yaw);
    this.riding = false;
    this.floats = what;
  }

  /** In a balloon or a boat, or on something at the fair. */
  get aboard(): boolean {
    return (
      this.floats !== null ||
      this.sails !== null ||
      this.crews !== null ||
      this.rides !== null
    );
  }

  /** At the wheel of a boat. */
  sail(what: Vessel): void {
    this.mount(what.helm.x, what.helm.z, what.yaw);
    this.riding = false;
    this.sails = what;
  }

  /** On a boat that somebody else is sailing. */
  crew(what: Deck): void {
    what.keepUp(0);
    this.mount(what.spot.x, what.spot.z, what.yaw);
    this.riding = false;
    this.crews = what;
  }

  /** On something at the fair. */
  ride(what: Ride): void {
    this.cockpit = false;
    what.board();
    const {x, z} = what.seat;
    this.mount(x, z, what.seat.yaw);
    this.riding = false;
    this.rides = what;
    this.looked = false;
    // From behind them, or from where there is something to be seen of them.
    this.yaw = what.seat.yaw + (what.camera.round ?? 0);
    this.pitch = what.camera.pitch;
  }

  /** It goes round without them. */
  private leaveRide(): void {
    this.rides?.leave();
    this.rides = null;
  }

  /** One frame of that. What the stick does is up to the ride. */
  private stepRide(what: Ride, pressed: number, dt: number): void {
    const {stick, position, doing} = this;
    const still = this.dressing || this.hold;
    const along = pressed - stick.y;
    what.step(
      {
        across: still ? 0 : THREE.MathUtils.clamp(stick.x, -1, 1),
        along: still ? 0 : THREE.MathUtils.clamp(along, -1, 1),
        lift: still ? 0 : pressed,
        yaw: this.yaw,
      },
      Math.min(dt, 0.1),
    );
    const {seat} = what;
    const floor = what.stands ? seat.y : seat.y - FAIR.sat;
    position.set(seat.x, floor + FLY.eyeHeight, seat.z);
    this.stilled(dt);
    if (this.cockpit !== this.looked) {
      // Straight ahead, however they were looked at; and the other way round.
      this.looked = this.cockpit;
      this.yaw = seat.yaw + (this.cockpit ? 0 : (what.camera.round ?? 0));
      this.pitch = this.cockpit ? -0.1 : what.camera.pitch;
    } else if (what.follows && this.fingers.size === 0) {
      const k = 1 - Math.exp(-FAIR.turn * dt);
      this.yaw += angle(seat.yaw - this.yaw) * k;
    } else {
      this.yaw += this.cockpit ? what.faced : what.turned;
    }
    doing.yaw = seat.yaw;
    doing.feet.set(seat.x, floor, seat.z);
    if (what.stands) {
      doing.hop = what.seat.cheer ?? 0;
    } else if (!what.mount) {
      doing.bench = seat;
    }
    this.eased = position.y;
    this.follow(dt, 1);
    if (what.over) {
      this.dismount();
    }
  }

  /** Down on the grass beside it. */
  private getDown(what: Ride): void {
    this.leaveRide();
    this.doing.bench = null;
    const {position} = this;
    for (const [x, z] of this.besideRide(what)) {
      const ground = this.groundAt(x, z);
      const spot = this.walk(x, z, ground);
      if (spot) {
        position.y = ground + FLY.eyeHeight;
        this.moveTo(spot.x, spot.z);
        break;
      }
    }
    this.standing = this.grounded = true;
    this.was.copy(position);
  }

  /** One frame of that: stood where they are on it, and free to look about. */
  private stepCrew(what: Deck, dt: number): void {
    const {position, doing} = this;
    if (!what.keepUp(dt)) {
      this.dismount();
      return;
    }
    const {x, y, z} = what.spot;
    position.set(x, y + FLY.eyeHeight, z);
    this.stilled(dt);
    // With the boat as it comes round, and not back to looking ahead: there is
    // nothing for them to steer by.
    this.yaw += what.turned;
    doing.yaw = what.yaw;
    doing.feet.set(x, y, z);
    this.eased = position.y;
    this.follow(dt, 1);
  }

  /** One frame of that. Across is the wheel, forward is faster and back is
   *  slower, and the other way if it has stopped. */
  private stepSail(what: Vessel, pressed: number, dt: number): void {
    const {stick, position, doing} = this;
    const still = this.dressing || this.hold;
    what.go(
      still ? 0 : THREE.MathUtils.clamp(stick.x, -1, 1),
      still ? 0 : THREE.MathUtils.clamp(pressed - stick.y, -1, 1),
      dt,
    );
    const {x, y, z} = what.helm;
    position.set(x, y + FLY.eyeHeight, z);
    this.stilled(dt);
    if (this.fingers.size === 0 && !still) {
      const {turn, pitch} = SAILING.camera;
      this.yaw += angle(what.yaw - this.yaw) * (1 - Math.exp(-turn * dt));
      this.pitch += (pitch - this.pitch) * (1 - Math.exp(-1.2 * dt));
    }
    doing.yaw = what.yaw;
    doing.helm = {over: what.wheel, high: what.wheelHigh};
    doing.feet.set(x, y, z);
    this.eased = position.y;
    this.follow(dt, 1);
  }

  /** On to whatever it is alongside that can be walked on, and if there is
   *  nothing they are still on its deck. */
  private stepOff(what: Vessel | Deck): void {
    const {position} = this;
    const {x, y, z} = what.helm;
    this.sails = this.crews = null;
    what.leave();
    for (const [px, pz] of what.beside()) {
      const spot = this.walk(px, pz, y);
      if (spot && spot.y > 0.2 && Math.abs(spot.y - y) < 2) {
        this.moveTo(spot.x, spot.z);
        this.was.copy(position);
        return;
      }
    }
    position.set(x, y + FLY.eyeHeight, z);
    this.moveTo(x, z);
    this.standing = this.grounded = true;
    this.was.copy(position);
  }

  /** One frame of that. The stick is which way to drift, up is the burner and
   *  down lets the warm air out. They stand in the basket all the while. */
  private stepFloat(what: Balloon, pressed: number, dt: number): void {
    const {stick, position, doing} = this;
    const still = this.dressing || this.hold;
    const push = still ? 0 : -stick.y;
    const side = still ? 0 : stick.x;
    const long = Math.max(1, Math.hypot(push, side));
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    what.go(
      (-sin * push + cos * side) / long,
      (-cos * push - sin * side) / long,
      still ? 0 : THREE.MathUtils.clamp(pressed, -1, 1),
      true,
      dt,
    );
    const {at} = what;
    const floor = at.y + BALLOON.basket.floor;
    position.set(at.x, floor + FLY.eyeHeight, at.z);
    this.stilled(dt);
    if (!still) {
      // They look out the way that the camera does.
      doing.yaw += angle(this.yaw - doing.yaw) * (1 - Math.exp(-3 * dt));
    }
    doing.feet.set(at.x, floor, at.z);
    this.eased = position.y;
    this.follow(dt, 1);
  }

  /** Stood in something that is carrying them along, and doing nothing else. */
  private stilled(dt: number): void {
    const {position} = this;
    this.was.copy(position);
    this.from.copy(position);
    this.velocity.set(0, 0, 0);
    this.standing = this.grounded = true;
    this.diving = this.springing = this.rising = false;
    this.falling = this.sinking = this.charged = 0;
    this.knelt = this.launched = Infinity;
    this.hop = this.slide = this.slip = null;
    this.roll *= Math.exp(-4 * dt);
    this.letGo();
    Object.assign(this.doing, {
      size: 1,
      way: "foot",
      landed: Infinity,
      ready: false,
      skid: false,
      falls: false,
    });
    this.doing.velocity.set(0, 0, 0);
    this.settle(dt);
  }

  /** Nothing left of whatever they were doing before they got in. */
  private settle(dt: number): void {
    const calm = Math.exp(-10 * dt);
    for (const k of [
      "dive",
      "launch",
      "hop",
      "sprint",
      "pace",
      "skim",
      "surge",
      "tuck",
      "brake",
      "slip",
    ] as const) {
      this.doing[k] *= calm;
    }
  }

  /** One frame of that. The stick is the steering wheel, across, and the
   *  pedals, up and down, or a kart or a car has its own for both; the round
   *  button where the two for up and down were is the handbrake, and so is the
   *  space bar. */
  private stepDrive(what: Driven, dt: number): void {
    const {stick, wheel, held, position, doing, was} = this;
    const pedals =
      wheel.pedals -
      stick.y +
      (held.has("e") ? 1 : 0) -
      (held.has("q") ? 1 : 0);
    const stays = what.go(
      THREE.MathUtils.clamp(-stick.x - wheel.turn, -1, 1),
      this.hold ? null : THREE.MathUtils.clamp(pedals, -1, 1),
      this.handbrake || held.has(" "),
      dt,
    );
    const {at, velocity} = what;
    position.set(at.x, at.y + what.spec.camera.eyes, at.z);
    this.seenFrom = what.spec;
    was.copy(position);
    this.from.copy(position);
    this.velocity.set(0, 0, 0);
    this.standing = this.grounded = true;
    this.diving = this.springing = this.rising = false;
    this.falling = this.sinking = this.charged = 0;
    this.knelt = this.launched = Infinity;
    this.hop = this.slide = this.slip = null;
    this.roll *= Math.exp(-4 * dt);
    this.shake(dt);
    this.letGo();
    // The camera comes round behind it: between where it points and where it
    // is really going, or a slide would be watched from the side.
    if (this.fingers.size === 0) {
      const fast = Math.hypot(velocity.x, velocity.z);
      const slides =
        fast > 3 ? angle(Math.atan2(-velocity.x, -velocity.z) - what.yaw) : 0;
      const behind = what.yaw + (Math.abs(slides) < 1.6 ? slides * 0.45 : 0);
      const {turn, pitch} = what.spec.camera;
      this.yaw += angle(behind - this.yaw) * (1 - Math.exp(-turn * dt));
      this.pitch += (pitch - this.pitch) * (1 - Math.exp(-1.6 * dt));
    }
    Object.assign(doing, {
      size: this.size(),
      way: "foot",
      yaw: what.yaw,
      landed: Infinity,
      ready: false,
      skid: false,
      falls: false,
    });
    doing.feet.copy(at);
    doing.velocity.copy(velocity);
    this.settle(dt);
    this.follow(dt, doing.size);
    if (!stays) {
      this.dismount();
    }
  }

  /** Over the side of the basket: down on the ground, if it is, and if not
   *  they fly, or fall, as they do anywhere else. */
  private climbOut(what: Balloon): void {
    const {position} = this;
    const {x, y, z} = what.at;
    this.floats = null;
    const off = BALLOON.basket.half + 0.8;
    // Out on the side they are looking over.
    const {yaw} = this.doing;
    for (const turn of [0, 1.6, -1.6, 3.1]) {
      const px = x - Math.sin(yaw + turn) * off;
      const pz = z - Math.cos(yaw + turn) * off;
      const spot = what.above < 1.5 ? this.walk(px, pz, y) : null;
      if (spot && Math.abs(spot.y - y) < 1.5) {
        this.moveTo(spot.x, spot.z);
        this.was.copy(position);
        return;
      }
    }
    position.set(
      x - Math.sin(yaw) * off,
      y + FLY.eyeHeight,
      z - Math.cos(yaw) * off,
    );
    this.lag.set(x - position.x, 0, z - position.z);
    this.was.copy(position);
    this.standing = this.gravity;
    this.grounded = false;
  }

  /** And down again, or out, on whichever side there is room. */
  dismount(): void {
    if (this.floats) {
      this.climbOut(this.floats);
      return;
    }
    if (this.rides) {
      this.getDown(this.rides);
      return;
    }
    const boat = this.sails ?? this.crews;
    if (boat) {
      this.stepOff(boat);
      return;
    }
    if (!this.riding && !this.driven) {
      return;
    }
    const off = this.driven ? this.driven.spec.wide + 0.3 : 1;
    if (this.driven) {
      this.driven = null;
      this.position.y = this.doing.feet.y + FLY.eyeHeight;
    }
    const {yaw} = this.doing;
    const {x, y, z} = this.position;
    this.riding = false;
    this.stopErrand();
    this.velocity.set(0, 0, 0);
    for (const side of [-1, 1]) {
      const px = x + Math.cos(yaw) * side * off;
      const pz = z - Math.sin(yaw) * side * off;
      const spot = this.walk(px, pz, y - FLY.eyeHeight);
      if (spot && Math.abs(spot.y - (y - FLY.eyeHeight)) < 1) {
        this.moveTo(spot.x, spot.z);
        break;
      }
    }
    this.was.copy(this.position);
  }

  /** Puts them there at once, with the camera to follow. */
  private moveTo(x: number, z: number): void {
    const {position} = this;
    this.lag.set(position.x - x, 0, position.z - z);
    position.x = x;
    position.z = z;
    position.y = this.under(x, z, position.y) + FLY.eyeHeight;
  }

  /** How far there is under their feet, or under the feet of what they are on,
   *  metres. None of it counts while they hold on to something. */
  get offGround(): number {
    const {way, feet} = this.doing;
    return way === "climb" || way === "swim"
      ? 0
      : Math.max(
          0,
          feet.y - this.under(feet.x, feet.z, feet.y + FLY.eyeHeight),
        );
  }

  /** In the air, and not only stepping down off a kerb. */
  get airborne(): boolean {
    return this.hop !== null || (!this.grounded && this.falling > 3);
  }

  /** The horse's nose is a long way ahead of whoever is on it, and does not go
   *  through walls either. */
  private noseOut(): void {
    const {position, probe, solids} = this;
    const {ahead, room} = HORSES.nose;
    const {yaw} = this.doing;
    const x = position.x - Math.sin(yaw) * ahead;
    const z = position.z - Math.cos(yaw) * ahead;
    probe.set(x, position.y, z);
    if (!solids.clear(probe, room, this.nudge)) {
      return;
    }
    const dx = probe.x - x;
    const dz = probe.z - z;
    if (dx === 0 && dz === 0) {
      return;
    }
    probe.set(position.x + dx, position.y, position.z + dz);
    if (solids.free(probe, this.radius())) {
      position.x = probe.x;
      position.z = probe.z;
    }
  }

  /** Begin, or stop, being looked at. */
  dress(on: boolean): void {
    if (!this.aboard) {
      // It would be gone from under them, a long way up.
      this.dismount();
    }
    this.dressing = on;
    this.spin = 0;
    this.lift = 0;
    this.fingers.clear();
    this.pinch = null;
    if (!on) {
      // Round again, to face the way they are going.
      this.doing.yaw = this.yaw;
    }
    if (on) {
      this.swoop = null;
      this.velocity.set(0, 0, 0);
      if (this.doing.way === "swim") {
        // Up out of the water, or there would be only a head to look at.
        this.standing = false;
        this.position.y = this.was.y = FLY.eyeHeight + 0.35;
      }
    }
  }

  /** How near it may come to a wall. */
  private radius(at = this.position): number {
    const above = at.y - Math.max(0, this.groundAt(at.x, at.z));
    const near = VIEW.near + Math.max(0, above) * VIEW.nearPerMetre;
    return Math.max(BUMP.closest, near * BUMP.clear);
  }

  /** Down on a bench, once they have stood by it for a moment, and up again
   *  for the stick or the up button. True while they are sat there. */
  private stepBench(asked: number, dt: number): boolean {
    const {doing, position} = this;
    const pushed = Math.hypot(this.stick.x, this.stick.y) > 0.2;
    // Got up from one, they are let stand there until they have moved.
    this.rested &&= !pushed;
    if (doing.bench) {
      if (asked > 0) {
        this.gettingUp = this.rested = true;
      }
      if (asked > 0 || pushed || !this.idle) {
        doing.bench = null;
        this.waits = 0;
        return asked > 0;
      }
      this.comeRound(doing.bench.yaw, BENCH.camera, dt);
      return true;
    }
    const still =
      this.idle &&
      asked === 0 &&
      !pushed &&
      !this.rested &&
      !this.wanted &&
      !this.eager &&
      !doing.cuddle &&
      !doing.pets &&
      Math.hypot(this.velocity.x, this.velocity.z) < 0.3;
    const {x, y, z} = position;
    const seat = still ? seats.near(x, y - FLY.eyeHeight, z) : null;
    this.waits = seat ? this.waits + dt : 0;
    if (seat && this.waits > BENCH.after) {
      doing.bench = seat;
      // Straight ahead, however they came to it.
      doing.yaw = seat.yaw;
      this.turning = 0;
      this.velocity.set(0, 0, 0);
    }
    return doing.bench !== null;
  }

  /** The camera goes round to the front of somebody who has sat down facing
   *  that way, unless there is a finger looking round. */
  private comeRound(
    yaw: number,
    {round, pitch, lasts}: {round: number; pitch: number; lasts: number},
    dt: number,
  ): void {
    this.turning += dt;
    if (this.fingers.size > 0) {
      this.turning = Infinity;
    } else if (this.turning < lasts) {
      const k = 1 - Math.exp(-2.6 * dt);
      this.yaw += angle(yaw + round - this.yaw) * k;
      this.pitch += (pitch - this.pitch) * k;
    }
  }

  /** Whether it is to a sheep that they are down on one knee. */
  private shears = false;

  /** What they are down to, and where it is to be seen from. */
  private get low(): typeof SHEEP | typeof DOGS.pets | typeof CUDDLE {
    return !this.doing.pets ? CUDDLE : this.shears ? SHEEP : DOGS.pets;
  }

  /** Down on one knee to a sheep there, to shear it. */
  kneelTo(x: number, z: number): void {
    const {doing, position} = this;
    doing.pets = this.shears = true;
    doing.yaw = Math.atan2(position.x - x, position.z - z);
    this.turning = 0;
    this.velocity.set(0, 0, 0);
  }

  /** Down with the cat, or up again. What is pressed for that is not also to
   *  kneel, or to jump, so it is kept from the rest of them: this gives back
   *  what is left. */
  private sitDown(asked: number, dt: number): number {
    const {doing} = this;
    if (this.gettingUp) {
      this.gettingUp = asked > 0;
      return this.gettingUp ? 0 : asked;
    }
    if (this.stepBench(asked, dt)) {
      return 0;
    }
    if (!doing.cuddle && !doing.pets) {
      const {eager} = this;
      if (!(this.wanted || eager) || asked >= 0 || !this.idle) {
        return asked;
      }
      doing.cuddle = this.wanted;
      doing.pets = !this.wanted;
      this.shears = false;
      if (eager && doing.pets) {
        const {x, z} = this.position;
        doing.yaw = Math.atan2(x - eager.x, z - eager.z);
      }
      this.turning = 0;
      this.velocity.set(0, 0, 0);
    } else if (asked > 0) {
      doing.cuddle = doing.pets = false;
      this.gettingUp = true;
      return 0;
    } else if (Math.hypot(this.stick.x, this.stick.y) > 0.2) {
      doing.cuddle = doing.pets = false;
      return asked;
    }
    // Round to the front of them, or all there is to see of it is their back.
    const {camera} = this.low;
    this.comeRound(doing.yaw, camera, dt);
    return 0;
  }

  /** On their own two feet on something, and not on their way anywhere. */
  get idle(): boolean {
    return (
      this.standing &&
      this.grounded &&
      this.doing.way === "foot" &&
      !this.riding &&
      !this.driven &&
      !this.aboard &&
      !this.dressing &&
      !this.errand &&
      !this.swoop &&
      !this.slip &&
      !this.bare
    );
  }

  /** Timed as it is pressed and not once a frame, or a tablet with a lot to
   *  draw would miss the second of two quick ones. */
  private pressUp(): void {
    const now = performance.now();
    this.twice = now - this.pressedAt < LAUNCH.twice * 1000;
    this.pressedAt = this.twice ? -Infinity : now;
  }

  update(dt: number): void {
    const twice = this.twice;
    this.twice = false;
    if (!this.idle) {
      this.doing.cuddle = this.doing.pets = false;
      this.doing.bench = null;
    }
    const {dressing, from} = this;
    from.copy(this.was);
    this.dressed +=
      ((dressing && !this.bare ? 1 : 0) - this.dressed) *
      (1 - Math.exp(-FOLLOW.dressRate * dt));
    // A hand on the stick, or a drag, takes the camera back.
    if (
      this.swoop &&
      (Math.hypot(this.stick.x, this.stick.y) > 0.2 || this.lift !== 0)
    ) {
      this.swoop = null;
    }
    if (
      (this.errand || this.skimming) &&
      (dressing ||
        this.hold ||
        this.lift !== 0 ||
        Math.hypot(this.stick.x, this.stick.y) > 0.2)
    ) {
      this.stopErrand();
    }
    this.reads &&=
      this.idle &&
      this.lift === 0 &&
      Math.hypot(this.stick.x, this.stick.y) < 0.2;
    const drawn = this.doing.cuddle
      ? CUDDLE.camera.near
      : this.doing.pets
        ? this.low.camera.near
        : this.doing.bench
          ? BENCH.camera.near
          : this.reads
            ? READS.near
            : this.skimming
              ? ERRAND.skim.back
              : this.errand?.way.length
                ? ERRAND.back
                : this.aloft()
                  ? CLIMB.back
                  : 1;
    this.drawn +=
      (drawn - 1 - this.drawn) * (1 - Math.exp(-ERRAND.skim.ease * dt));
    const left = this.stepHalt(dt);
    if (this.stepSkim(dt, left)) {
      this.standing = false;
      this.diving = false;
      this.sinking = 0;
      this.knelt = this.launched = Infinity;
      this.letGo();
      this.place(dt);
      return;
    }
    if (this.stepSwoop(dt, left)) {
      this.standing = false;
      this.diving = false;
      this.sinking = 0;
      this.knelt = this.launched = Infinity;
      this.letGo();
      this.was.copy(this.position);
      if (this.arrived !== null) {
        this.standing = true;
        this.grounded = false;
        this.falling = 0;
      }
      this.place(dt);
      if (this.arrived !== null) {
        this.doing.yaw = this.arrived;
        this.arrived = null;
      }
      return;
    }
    if (this.driven) {
      this.stepDrive(this.driven, dt);
      return;
    }
    this.roll *= Math.exp(-4 * dt);
    const keys = this.held;
    const pressed =
      dressing || this.hold
        ? 0
        : this.lift +
          (keys.has("e") || keys.has(" ") ? 1 : 0) -
          (keys.has("q") ? 1 : 0);
    this.wide +=
      ((this.aboard && !dressing ? 1 : 0) - this.wide) *
      (1 - Math.exp(-1.6 * dt));
    if (this.floats) {
      this.stepFloat(this.floats, pressed, dt);
      return;
    }
    this.doing.helm = undefined;
    if (this.rides) {
      this.stepRide(this.rides, pressed, dt);
      return;
    }
    if (this.sails) {
      this.stepSail(this.sails, pressed, dt);
      return;
    }
    if (this.crews) {
      this.stepCrew(this.crews, dt);
      return;
    }
    // It may have been let go of again since the last frame.
    const asked = this.sitDown(
      twice && !dressing && !this.hold ? 1 : pressed,
      dt,
    );
    const {doing, riding, gravity, flies} = this;
    if ((gravity || riding) && !flies && !dressing && !this.standing) {
      // Let go of in the air, they fall.
      this.standing = true;
      this.grounded = this.diving = false;
      this.falling = Math.max(0, -this.velocity.y);
    }
    // A horse does not fly, unless it has wings, and nor does anyone if there is
    // gravity. Up is to jump.
    const lift = (riding || gravity) && !flies ? 0 : asked;
    const springs = asked > 0 && (twice || !this.springing);
    this.springing = asked > 0;
    if (!gravity || riding) {
      this.climber.letGo();
    } else if (this.stepClimb(asked, springs, dt)) {
      return;
    }
    if (
      (riding || gravity) &&
      !flies &&
      springs &&
      this.grounded &&
      !this.hop
    ) {
      const swims = doing.way === "swim";
      if (swims || doing.way === "foot") {
        const pull = HOP.gravity;
        const {jump} = SWIM;
        const high = swims
          ? riding
            ? jump.horse
            : jump.foot
          : riding
            ? HORSES.jump
            : CLIMB.jump;
        this.leapt = swims;
        // A launch makes a far bigger one of its own.
        if (swims && (riding || !(twice || this.primed))) {
          this.splash(SWIM.splash.out);
        }
        this.hop = {up: Math.sqrt(2 * pull * high), pull};
        this.sprang = this.hop.up;
        this.handsIn = false;
        this.headIn = Infinity;
        this.slip = null;
      }
    }
    // Kneeling to go up from is for everyone but a horse. In the water there is
    // nothing to kneel on, but it is got ready for in the same way.
    const swimming = doing.way === "swim";
    const kneels = !riding && (lift < 0 || (gravity && asked < 0));
    this.knelt =
      kneels &&
      this.standing &&
      this.grounded &&
      (swimming || doing.way === "foot")
        ? 0
        : this.knelt + dt;
    if (this.knelt === 0) {
      this.charged += dt;
    } else if (this.knelt > LAUNCH.within || this.charged < LAUNCH.charge) {
      // Got up too soon, they have it all to do again.
      this.charged = 0;
    }
    const {x: px, y: py, z: pz} = this.position;
    const chute =
      this.grounded && !riding && slides.under(px, py - FLY.eyeHeight, pz);
    this.sits =
      (gravity || chute) &&
      !riding &&
      asked < 0 &&
      doing.way === "foot" &&
      (chute ||
        this.slip !== null ||
        (this.grounded && this.bank(...this.lie(), CLIMB.slip.ground.held)));
    if (gravity && !riding && springs) {
      this.spring(twice);
    }
    if (lift > 0) {
      if (flies) {
        // Only up off the ground.
      } else if (twice) {
        if (this.launched === Infinity) {
          this.launch(true);
        }
        this.whole = true;
      } else if (!this.rising && this.standing && this.primed) {
        this.launch();
      }
      this.standing = false;
      doing.landed = this.knelt = Infinity;
    }
    this.rising = lift > 0;
    this.launched += dt;
    if (
      this.launched > LAUNCH.lasts ||
      lift < 0 ||
      (lift === 0 && !this.hero && !this.whole && this.launched > LAUNCH.tap) ||
      (this.hero && (this.hop?.up ?? 0) < CLIMB.hero.slows)
    ) {
      this.launched = Infinity;
    }
    // Sat down on a slope they are not on one knee.
    doing.ready =
      this.standing &&
      !swimming &&
      this.knelt < LAUNCH.waits &&
      !this.sits &&
      !this.slip;
    this.sinking =
      lift < 0 && !this.standing && !riding ? this.sinking + dt : 0;
    if (!this.standing || dressing) {
      this.hop = null;
    }
    this.shake(dt);
    this.stir(asked < 0 && !riding, dt);
    this.readied = this.primed ? 0 : this.readied + dt;
    const course = this.stepErrand(dt);
    const flatOut =
      this.standing &&
      doing.way === "foot" &&
      (course !== null || this.footing.track(this.position.x, this.position.z));
    doing.sprint +=
      ((flatOut ? 1 : 0) - doing.sprint) *
      (1 - Math.exp(-PERSON.sprintUp * dt));
    this.diving =
      this.sinking > DIVE.held &&
      (this.diving ||
        this.position.y - FLY.eyeHeight - this.floor() > DIVE.from);
    const over = this.position.y - FLY.eyeHeight - this.floor();
    const sea = this.position.y - over <= PERSON.floats + 0.12 + FLY.eyeHeight;
    this.stoops = flies && !this.standing && lift < 0 ? this.stoops + dt : 0;
    // Up a wall is only up the wall.
    const rises = flies && !this.standing && !this.runs && lift > 0;
    this.soars = rises ? this.soars + dt : 0;
    this.stooping =
      !this.runs &&
      this.stoops > WINGS.dive.held &&
      over > (this.stooping ? (sea ? 0 : 0.5) : 1) * WINGS.dive.from;
    // Down on one knee, they stay there until it is over.
    const stuck =
      this.hold ||
      (this.standing &&
        ((doing.landed >= 0 && doing.landed < DIVE.stuck) || doing.ready));
    const really = this.velocity.x ** 2 + this.velocity.z ** 2;
    const pushed =
      riding &&
      !this.leapt &&
      doing.way === "foot" &&
      Math.hypot(this.stick.x, this.stick.y) > HORSES.flatOut;
    // Sent somewhere across the water, a horse gets up speed as it does on
    // land. With the stick it only swims, or nobody could keep it off the boats.
    const surges = riding && doing.way === "swim" && course !== null;
    const {builds, loses} = riding ? HORSES : PERSON;
    const gait = this.paces ?? HORSES.speeds[this.gait];
    // No quicker through the air than they swam, or to jump all the way across
    // the harbour would be the way to go.
    const wet = doing.way === "swim" || (this.leapt && !this.hero);
    const slowest = wet ? PERSON.swim : gait.ride;
    const most = riding ? gait.builds : 1;
    // Held up by something, it has to begin again.
    const least = riding
      ? 0.6 * THREE.MathUtils.lerp(slowest, HORSES.fastest, doing.pace)
      : PERSON.run * 0.8;
    // Towards what it can be, and not cut off there: a slower speed may have
    // been picked at a gallop.
    const pace =
      (flatOut || pushed || surges) && !stuck && really > least ** 2 ? most : 0;
    doing.pace =
      doing.pace < pace
        ? Math.min(pace, doing.pace + dt / builds)
        : Math.max(pace, doing.pace - (dt * loses) / builds);
    doing.surge +=
      ((riding && doing.way === "swim" ? doing.pace : 0) - doing.surge) *
      (1 - Math.exp(-HORSES.surge.ease * dt));
    const free = !this.standing
      ? flies
        ? this.onWings() *
          THREE.MathUtils.lerp(1, WINGS.dive.along, doing.stoop) *
          (1 - doing.soar)
        : Math.max(this.speed(), SKIM.speed * doing.skim)
      : riding
        ? THREE.MathUtils.lerp(slowest, HORSES.fastest, doing.pace)
        : wet
          ? PERSON.swim
          : THREE.MathUtils.lerp(
              this.hero ? CLIMB.hero.across : PERSON.run,
              THREE.MathUtils.lerp(PERSON.sprint, PERSON.fastest, doing.pace),
              doing.sprint,
            );
    const speed = free * (1 - (GRAIN.slows * this.sunk) / GRAIN.deep);
    this.perched &&= Math.hypot(this.stick.x, this.stick.y) > 0.15;
    const still = dressing || stuck || this.perched;
    // The stick's y is positive downward: pulling it back is backwards.
    const fwd = still ? 0 : -this.stick.y;
    const side = still ? 0 : this.stick.x;
    this.swing(fwd, side, dt);
    const sin = Math.sin(this.yaw - this.swung);
    const cos = Math.cos(this.yaw - this.swung);
    const want = new THREE.Vector3(
      (-sin * fwd + cos * side) * speed,
      this.standing
        ? 0
        : flies
          ? this.beats(lift)
          : lift * FLY.climb * (speed / FLY.speed),
      (-cos * fwd - sin * side) * speed,
    );
    if (course && !stuck) {
      want.set(course.x * speed, 0, course.y * speed);
    } else if (riding && this.paces) {
      this.letGo();
      this.yaw -= side * this.paces.turns * dt;
      // Turning on the spot, it walks round.
      const go = fwd < -0.3 ? 0 : Math.max(fwd, Math.abs(side) * 0.6) * speed;
      want.set(-Math.sin(this.yaw) * go, 0, -Math.cos(this.yaw) * go);
    }
    const down = this.velocity.y;
    if (riding && !course) {
      this.corner(want, dt);
    }
    this.velocity.lerp(
      want,
      1 -
        Math.exp(
          -(course
            ? ERRAND.response
            : this.shot
              ? RAMP.drift
              : riding
                ? this.standing
                  ? HORSES.response
                  : WINGS.response
                : gravity && !this.grounded
                  ? CLIMB.drift
                  : FLY.response) * dt,
        ),
    );
    const runs = this.findWall(
      course ? 0 : Math.hypot(fwd, side),
      want,
      over,
      lift,
    );
    if (runs) {
      const {way} = runs;
      const fast = Math.min(WINGS.wall.runs, this.onWings());
      const ease = 1 - Math.exp(-6 * dt);
      const now = this.velocity;
      now.x += (-runs.z * way * fast - now.x) * ease;
      now.z += (runs.x * way * fast - now.z) * ease;
      const {up, clear} = WINGS.wall;
      const climbs = lift || THREE.MathUtils.clamp(clear - over, 0, 1);
      now.y += (climbs * up - now.y) * ease;
    } else if (flies && !this.standing && lift < 0) {
      // It has to be slowing down in time, and not only meaning to.
      const {gentle, eases, water} = WINGS.dive;
      const least = sea && this.stooping ? water.fast : gentle;
      const most = least + eases * Math.max(0, over);
      this.velocity.y = Math.max(this.velocity.y, -most);
    }
    this.brake();
    this.leap();
    this.steerLeap(Math.hypot(fwd, side) > 0.3, dt);
    this.stepSlide(!course && Math.hypot(fwd, side) < 0.15, lift, dt);
    // Without gravity it is only down what is made for it, and on to the end.
    const slips = gravity || (this.standing && (chute || this.slip !== null));
    if (slips && !riding && !course) {
      this.stepSlip(want.x / speed, want.z / speed, chute, dt);
    } else {
      this.slip = null;
    }
    if (this.diving) {
      this.velocity.y = Math.max(
        -DIVE.most,
        Math.min(this.velocity.y, down - DIVE.faster * dt),
      );
    }
    if (this.launched < Infinity && !this.hero) {
      this.velocity.y = Math.max(
        this.velocity.y,
        LAUNCH.speed * Math.exp(-LAUNCH.fades * this.launched),
      );
    }
    if (stuck) {
      this.velocity.set(0, 0, 0);
    }
    if (this.diving) {
      this.pitch += (DIVE.level - this.pitch) * (1 - Math.exp(-2 * dt));
    }
    // What a drag with Shift held has done since the last time, and then the stick.
    const by = this.position.clone().sub(this.was);
    this.position.copy(this.was);
    if (by.lengthSq() > 0) {
      if (riding || gravity) {
        by.y = 0;
      } else if (by.y > 0.01) {
        this.standing = false;
      }
      this.glider.move(this.position, by, this.radius(), false, 0);
    }
    by.copy(this.velocity).multiplyScalar(dt);
    if (this.standing) {
      by.y = 0;
      this.slowed = this.upRamp(by.x, by.z, dt);
      by.x *= this.slowed;
      by.z *= this.slowed;
    }
    // On a way that has been worked out they are not also shown the way round
    // each wall, which may be the other way.
    this.glider.move(
      this.position,
      by,
      this.radius(),
      !course && !this.slide && !runs,
      dt,
    );
    if (runs) {
      this.keepToWall(runs, dt);
    } else if (riding && !course) {
      this.noseOut();
    }
    this.ranFor += dt;
    this.keepToSteps();
    this.rails?.(this.position);

    this.place(dt);
  }

  /** How much of a step over the map they get, as on a ramp some of it goes
   *  upward. */
  private upRamp(x: number, z: number, dt: number): number {
    // The step that takes them over the top begins just short of it, or just past.
    this.steeper = this.steep;
    this.steep = 0;
    const far = Math.hypot(x, z);
    const {position, grounded} = this;
    const on = slides.ramp(position.x, position.z);
    if (
      !grounded ||
      this.climber.out ||
      far < 1e-4 ||
      Math.abs(on - position.y + FLY.eyeHeight) > 0.3
    ) {
      return 1;
    }
    // By what is just behind them, as at the top there is nothing in front.
    const by = 0.1 / far;
    const behind = slides.ramp(position.x - x * by, position.z - z * by);
    const ahead = slides.ramp(position.x + x * by, position.z + z * by);
    const steep = (behind > -Infinity ? on - behind : ahead - on) / 0.1;
    if (Math.abs(steep) > RAMP.steepest) {
      return 1;
    }
    this.steep = steep;
    const along = Math.min(1, (RAMP.most * dt) / far);
    return along / Math.sqrt(1 + steep * steep);
  }

  /** Off the top of a ramp, if they are going up it fast enough and it goes no
   *  further. `floor` is where their eyes would be on what is under them. */
  private shoot(floor: number, dt: number): void {
    const {position, velocity, was} = this;
    if (dt <= 0) {
      return;
    }
    const went = Math.hypot(position.x - was.x, position.z - was.z);
    const up = (Math.max(this.steep, this.steeper) * went) / dt;
    const rise = (floor - was.y) / dt;
    if (this.grounded && !this.hop && up > RAMP.least && rise < up * 0.6) {
      this.hop = {up, pull: RAMP.gravity};
      this.shot = true;
      velocity.x *= this.slowed;
      velocity.z *= this.slowed;
      this.slip = this.slide = null;
    }
  }

  /** The wall that it is to run along, if it is flown at one or is on one
   *  already. `pushed` is how far the stick is, and `want` where to. */
  private findWall(
    pushed: number,
    want: THREE.Vector3,
    over: number,
    lift: number,
  ): FlyCamera["runs"] {
    const W = WINGS.wall;
    const long = Math.hypot(want.x, want.z);
    if (!this.winging || this.hold || pushed < 0.2 || long < 0.1) {
      this.leaveWall();
      return null;
    }
    const [dx, dz] = [want.x / long, want.z / long];
    const {runs} = this;
    if (runs) {
      const off = dx * runs.x + dz * runs.z;
      const along = (-dx * runs.z + dz * runs.x) * runs.way;
      if ((lift < 0 && over < W.least) || off > W.away || along < W.back) {
        this.leaveWall();
      }
      return this.runs;
    }
    const {stoop, soar} = this.doing;
    if (over < W.from || this.ranFor < W.rests || stoop > 0.5 || soar > 0.5) {
      return null;
    }
    this.probe.copy(this.position);
    const n = this.climber.against(this.probe, -dx, -dz, this.radius());
    if (!n || dx * n.x + dz * n.z > -W.square || !this.liesOver(n)) {
      return null;
    }
    // On the way it was going already; or if that is straight at it, whichever
    // way it is facing by a hair.
    const {velocity} = this;
    const tends = -(velocity.x + dx) * n.z + (velocity.z + dz) * n.x;
    this.runs = {...n, way: tends < 0 ? -1 : 1, turning: true};
    return this.runs;
  }

  /** Whether it can lie over sideways with its feet on a wall that is that way
   *  out, and not have its rider in the house across the lane. */
  private liesOver({x, z}: {x: number; z: number}): boolean {
    const {head, room} = WINGS.wall;
    const {position, probe, solids} = this;
    for (const far of [head / 2, head]) {
      const y = position.y - 0.3;
      probe.set(position.x + x * far, y, position.z + z * far);
      if (!solids.free(probe, room)) {
        return false;
      }
    }
    return true;
  }

  private leaveWall(): void {
    if (this.runs) {
      this.runs = null;
      this.ranFor = 0;
    }
  }

  /** Close in to the wall after a step along it, round its bends and in to its
   *  corners, and off the end of it. */
  private keepToWall(runs: NonNullable<FlyCamera["runs"]>, dt: number): void {
    const {position, was, climber} = this;
    const heading = (): number =>
      Math.atan2(runs.z * runs.way, -runs.x * runs.way);
    const before = heading();
    const [tx, tz] = [-runs.z * runs.way, runs.x * runs.way];
    const gone = (position.x - was.x) * tx + (position.z - was.z) * tz;
    const meant = (this.velocity.x * tx + this.velocity.z * tz) * dt;
    const radius = this.radius();
    // Into a corner, it goes on along the wall that is in front of it.
    const next =
      gone < meant * 0.4 ? climber.against(position, -tx, -tz, radius) : null;
    if (next && next.x * tx + next.z * tz < -0.6 && this.liesOver(next)) {
      runs.way = -next.z * runs.x + next.x * runs.z > 0 ? 1 : -1;
      Object.assign(runs, next, {turning: true});
      this.velocity.x = this.velocity.z = 0;
    } else {
      const n = climber.against(position, runs.x, runs.z, radius);
      if (!n || n.x * runs.x + n.z * runs.z < 0.3 || !this.liesOver(n)) {
        this.leaveWall();
        return;
      }
      Object.assign(runs, n);
      this.yaw += angle(heading() - before);
    }
    if (runs.turning) {
      const off = angle(heading() - this.yaw);
      this.yaw += off * (1 - Math.exp(-WINGS.wall.turns * dt));
      runs.turning = Math.abs(off) > 0.08;
    }
  }

  /** Over on to its side, or back up again. */
  private tipOver(dt: number): void {
    const {doing, aside, outward} = this;
    const W = WINGS.wall;
    if (!this.winging) {
      this.leaveWall();
    }
    const {runs} = this;
    const ease = 1 - Math.exp(-W.tips * dt);
    const over = runs ? runs.way : 0;
    doing.wall += (over - doing.wall) * ease;
    const r = this.radius();
    probeTo.set(0, 0, 0);
    if (runs) {
      const near = r + W.closer;
      probeTo.set(-runs.x * near, FLY.eyeHeight - W.down, -runs.z * near);
    }
    aside.lerp(probeTo, ease);
    doing.feet.add(aside);
    const {x, z} = runs ?? {x: 0, z: 0};
    outward.x += (x * W.out - outward.x) * ease * 0.5;
    outward.y += (z * W.out - outward.y) * ease * 0.5;
  }

  /** How fast something with wings goes, this high up and steered like this. */
  private onWings(): number {
    const {bends, most, speeds} = WINGS;
    const free = Math.min(most, (this.speed() * speeds[this.gait]) / FLY.speed);
    const bend = THREE.MathUtils.smoothstep(
      Math.abs(this.stick.x),
      bends.from,
      bends.to,
    );
    return free - Math.max(0, free - HORSES.fastest) * bend;
  }

  /** How fast something with wings means to go up or down. */
  private beats(lift: number): number {
    const {down, more, most} = WINGS.dive;
    const speed =
      (lift *
        WINGS.climbs *
        FLY.climb *
        WINGS.speeds[this.gait] *
        this.speed()) /
      FLY.speed ** 2;
    if (!this.doing.stoop || lift > 0) {
      return (
        speed * THREE.MathUtils.lerp(1, WINGS.soar.faster, this.doing.soar)
      );
    }
    const dives = Math.min(most, more - speed * down);
    return -THREE.MathUtils.lerp(-speed, dives, this.doing.stoop);
  }

  /** Brings a ridden horse round to the way it is steered. Its speed is only
   *  eased towards what it should be, and if its direction were as well it
   *  would go wide of every corner, the wider the faster it went. */
  private corner(want: THREE.Vector3, dt: number): void {
    const {velocity} = this;
    const {sharp, most, slows} = HORSES.corner;
    const fast = Math.hypot(velocity.x, velocity.z);
    if (fast < 0.5 || Math.hypot(want.x, want.z) < 0.5) {
      return;
    }
    const now = Math.atan2(velocity.x, velocity.z);
    const off = angle(Math.atan2(want.x, want.z) - now);
    const by = THREE.MathUtils.clamp(
      off * (1 - Math.exp(-sharp * dt)),
      -most * dt,
      most * dt,
    );
    let left = fast * Math.exp(-slows * Math.abs(by));
    const over = left - HORSES.fastest;
    if (over > 0) {
      left -= over * (1 - Math.exp(-WINGS.bends.slows * Math.abs(by)));
    }
    velocity.x = Math.sin(now + by) * left;
    velocity.z = Math.cos(now + by) * left;
    // What it is steered at goes round with it, or easing towards that would
    // cut its speed instead: straight back would be a dead stop.
    const steer = Math.hypot(want.x, want.z);
    want.x = Math.sin(now + by) * steer;
    want.z = Math.cos(now + by) * steer;
  }

  /** Whether the way they have been given to somewhere goes over a bar here.
   *  Mostly it does not, and they are only cutting the corner by one. */
  private overBars(): boolean {
    const {errand} = this;
    const a = errand?.way[errand.next - 1];
    const b = errand?.way[errand.next];
    return !!a && !!b && bars.crossed(a, b);
  }

  /** Along the bars beside some steps, and not through them. */
  private keepToSteps(): void {
    const {position, was} = this;
    if (
      !this.standing ||
      !bars.keep(was, position, position.y - FLY.eyeHeight)
    ) {
      return;
    }
    // Between a bar and a wall that are close together, the wall has it.
    this.solids.clear(position, this.radius(), this.nudge);
    const {x, z} = position;
    if (bars.between(was.x, was.z, x, z, position.y - FLY.eyeHeight)) {
      position.x = was.x;
      position.z = was.z;
    }
  }

  /** How far off the next thing to jump is, the way they are going, and the
   *  height of its top; or null. It feels its way along the ground, as that
   *  may go up or down before they get there. */
  private inFront(
    x: number,
    z: number,
    reach: number,
  ): {far: number; top: number; hedge: boolean} | null {
    const {position, found} = this;
    const feet = position.y - FLY.eyeHeight;
    const {x: ax, z: az} = position;
    // Mostly there is nothing at all, and that is soon seen.
    if (!this.meets(ax, az, ax + x * reach, az + z * reach, -99)) {
      return null;
    }
    const steps = Math.ceil(reach / 0.6);
    const step = reach / steps;
    let y = this.under(ax, az, position.y);
    // Along the top of one, the rest of it is not in the way.
    const least = this.onWall ? feet : -Infinity;
    for (let k = 0; k < steps; k++) {
      const px = ax + x * step * k;
      const pz = az + z * step * k;
      const qx = px + x * step;
      const qz = pz + z * step;
      if (this.meets(px, pz, qx, qz, Math.max(y, least) + HOP.least)) {
        if (found.bar && !this.overBars()) {
          // Not to be run over, and nor is anything on the far side of it.
          return null;
        }
        let far = step * (k + found.share);
        let {top} = found;
        const hedge = found.hedge === true;
        if (hedge) {
          // That may only be the foot of it, with the rest just behind.
          const way = far + HOP.hedge.half;
          const [hx, hz] = [ax + x * way, az + z * way];
          while (this.meets(ax, az, hx, hz, top + 0.05) && found.hedge) {
            ({top} = found);
            far = Math.max(far, found.share * way);
          }
        }
        // The front of a house is no wall to be jumped: it stops them.
        const wall = this.solids.topNear(ax + x * far, az + z * far, 0.4);
        if (wall > top + 0.3 && wall > feet + HOP.most) {
          return null;
        }
        return {far, top, hedge};
      }
      y = this.under(qx, qz, y + FLY.eyeHeight);
    }
    return null;
  }
  private readonly found: InTheWay = {share: 0, top: 0};

  /** Whether there is anything to jump between two places, put in `found`. A
   *  hedge is only for a horse to: on foot they push through. */
  private meets(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    above: number,
  ): boolean {
    const {found} = this;
    if (this.riding) {
      return jumpable(ax, az, bx, bz, above, found);
    }
    found.hedge = false;
    return lowWalls.crossed(ax, az, bx, bz, above, found);
  }

  /** Their feet are never lower than the top of a wall they are crossing.
   *  Round a corner, or in the thick of a garden, there may have been no time
   *  to see it coming. */
  private clearOf(floor: number): void {
    const {position, from, found} = this;
    const {x, z} = position;
    const was = this.under(from.x, from.z, from.y) + FLY.eyeHeight;
    const most = Math.max(floor, was) - FLY.eyeHeight + HOP.least;
    if (
      (x !== from.x || z !== from.z) &&
      this.meets(from.x, from.z, x, z, most) &&
      !found.bar &&
      position.y - FLY.eyeHeight < found.top
    ) {
      position.y = found.top + FLY.eyeHeight + 0.05;
      this.hop = {up: Math.max(1, this.hop?.up ?? 0), pull: HOP.gravity};
    }
  }

  /** Takes them up off the ground in time for a wall in front of them, so that
   *  they are at the top of their jump as they go over it. */
  private leap(): void {
    const {velocity, position, hop} = this;
    const pace = Math.hypot(velocity.x, velocity.z);
    if (
      !this.standing ||
      this.slide ||
      this.paces ||
      // Shot off a ramp, they come down where they come down.
      this.shot ||
      pace < 0.5 ||
      (!hop && (!this.grounded || this.doing.way !== "foot"))
    ) {
      return;
    }
    let reach = Math.min(HOP.furthest, Math.max(0.6, pace * HOP.sees));
    const corner = this.errand?.way[this.errand.next];
    if (corner) {
      // What is straight on from where they are about to turn is not in the
      // way.
      const {x, z} = corner;
      const far = Math.hypot(x - position.x, z - position.z);
      reach = Math.min(reach, Math.max(0.6, far));
    }
    const wall = this.inFront(velocity.x / pace, velocity.z / pace, reach);
    if (!wall) {
      return;
    }
    let need = wall.top + HOP.clear - (position.y - FLY.eyeHeight);
    if (wall.hedge && !hop) {
      need += overHedge(pace);
      wall.far += HOP.hedge.half;
    }
    if (this.climbs(need - HOP.clear)) {
      return;
    }
    const t = Math.max(HOP.soonest, wall.far / pace);
    if (hop) {
      // Another one, before they are down from the last.
      if (hop.up * t - (hop.pull * t * t) / 2 < need - 0.1 && need > 0) {
        this.hop = {up: (2 * need) / t, pull: (2 * need) / (t * t)};
      }
      return;
    }
    if (need > 0 && t <= Math.sqrt((2 * need) / HOP.gravity)) {
      this.hop = {up: (2 * need) / t, pull: (2 * need) / (t * t)};
    }
  }

  /** Whether a garden wall that much higher than their feet is one to climb,
   *  and not to jump. Running somewhere by themselves they jump them all. */
  private climbs(high: number): boolean {
    return this.gravity && !this.riding && !this.errand && high > CLIMB.hop;
  }

  /** Climbing, or taking hold of something to climb. False if they are not. */
  private stepClimb(asked: number, springs: boolean, dt: number): boolean {
    const {climber, position, doing, dressing} = this;
    if (dressing || this.hold || this.errand) {
      climber.letGo();
      return false;
    }
    const fwd = -this.stick.y;
    const side = this.stick.x;
    if (climber.out) {
      this.swing(fwd, side, dt);
    }
    // Before the first of it, by the view as it was: see `swing`.
    const turned = this.yaw - (climber.out ? this.swung : 0);
    const sin = Math.sin(turned);
    const cos = Math.cos(turned);
    const wx = -sin * fwd + cos * side;
    const wz = -cos * fwd - sin * side;
    const push = Math.hypot(wx, wz);
    if (!climber.out && !this.takeHold(wx, wz, push, dt)) {
      return false;
    }
    const {out} = climber;
    if (out && springs && wx * out.x + wz * out.z > 0.4) {
      // Off it backwards.
      const {leap} = CLIMB;
      this.velocity.set(out.x * leap.out, 0, out.z * leap.out);
      this.hop = {up: leap.up, pull: HOP.gravity};
      climber.letGo();
      return false;
    }
    position.copy(this.was);
    const {stem} = climber;
    const on = climber.step(position, wx, wz, asked, this.radius(), dt);
    this.perched = !on && stem !== null && asked >= 0;
    this.hop = this.slide = this.slip = null;
    this.falling = 0;
    this.grounded = false;
    this.velocity.set(0, 0, 0);
    doing.climbed = climber.gone;
    doing.skid = false;
    doing.sprint = doing.pace = 0;
    this.place(dt);
    return true;
  }

  /** How near the camera there are to be no leaves, or they would hide
   *  whoever is climbing in among them. */
  get gap(): number {
    return this.climber.out
      ? this.camera.position.distanceTo(this.position) + CLIMB.gap
      : 0;
  }

  /** On a post or in a tree, or stood on top of one. */
  private aloft(): boolean {
    const {x, y, z} = this.position;
    const feet = y - FLY.eyeHeight;
    return (
      this.gravity &&
      (this.climber.stem !== null ||
        stems.topAt(x, z, feet + 0.05) > feet - 0.05)
    );
  }

  private takeHold(wx: number, wz: number, push: number, dt: number): boolean {
    const {climber, position} = this;
    if (push < 0.4) {
      this.against = 0;
      return false;
    }
    const dx = wx / push;
    const dz = wz / push;
    if (this.climber.grabLadder(position, dx, dz)) {
      return true;
    }
    const far = CLIMB.reach + 0.2;
    if (
      bars.between(
        position.x,
        position.z,
        position.x + dx * far,
        position.z + dz * far,
        position.y - FLY.eyeHeight,
      )
    ) {
      this.against = 0;
      return false;
    }
    if (climber.grabStem(position, dx, dz)) {
      return true;
    }
    const low = this.inFront(dx, dz, CLIMB.reach);
    if (low && this.climbs(low.top - position.y + FLY.eyeHeight)) {
      climber.grabLow(dx, dz, low.top);
      return true;
    }
    if (!climber.grabWall(position, dx, dz, this.radius())) {
      this.against = 0;
      return false;
    }
    this.against += dt;
    if (this.against < CLIMB.waits) {
      climber.letGo();
      return false;
    }
    this.against = 0;
    return true;
  }

  /** How the ground or a bridge rises under them, a metre along: to the east
   *  and to the south. Only as much as it does on both sides of them, or every
   *  kerb and the edge of every quay would be a slope. */
  private lie(): [number, number] {
    const {x, y, z} = this.position;
    const {feel} = CLIMB.slip.ground;
    const here = this.under(x, z, y);
    const rise = (dx: number, dz: number): number => {
      const on = this.under(x + dx, z + dz, y) - here;
      const back = here - this.under(x - dx, z - dz, y);
      if (on * back <= 0) {
        return 0;
      }
      return (Math.abs(on) < Math.abs(back) ? on : back) / feel;
    };
    return [rise(feel, 0), rise(0, feel)];
  }

  /** Whether that is as steep as `least`, and enough of it to slide down. */
  private bank(gx: number, gz: number, least: number): boolean {
    const steep = Math.hypot(gx, gz);
    if (steep < least) {
      return false;
    }
    const {x, y, z} = this.position;
    const {deep, long} = CLIMB.slip.ground;
    const foot = this.under(
      x - (gx / steep) * long,
      z - (gz / steep) * long,
      y,
    );
    return this.under(x, z, y) - foot > deep;
  }

  /** Down a roof or a bank, if it is steep and they are not going up it; or
   *  a gentler bank, with the button for down. `wx` and `wz` are the
   *  way they are steered; `chute` is whether they are on
   *  something made for it, which is as steep as it likes. */
  private stepSlip(wx: number, wz: number, chute: boolean, dt: number): void {
    const {position, velocity, doing} = this;
    const S = CLIMB.slip;
    if (doing.way === "swim") {
      this.slip = null;
      return;
    }
    const {x, y, z} = position;
    const feet = y - FLY.eyeHeight;
    const roof = (dx: number, dz: number): number =>
      this.solids.topNear(x + dx, z + dz, 0.01);
    const {feel, most} = chute ? S.chute : S;
    let gx = 0;
    let gz = 0;
    const here = this.grounded ? roof(0, 0) : -Infinity;
    const tiled = Math.abs(here - feet) < 0.3;
    const stack = tiled && chimneys.under(x, feet, z);
    if (tiled && !stack) {
      // How it rises each way: or by one side of them, at the edge of it.
      const rise = (dx: number, dz: number): number => {
        const ends = [roof(dx, dz) - here, here - roof(-dx, -dz)].filter(
          h => Math.abs(h) < most * feel,
        );
        return ends.reduce((a, b) => a + b, 0) / (ends.length || 1) / feel;
      };
      gx = rise(feel, 0);
      gz = rise(0, feel);
    } else if (!tiled && this.grounded) {
      [gx, gz] = this.lie();
    }
    const {sits} = this;
    const from = sits ? S.ground.held : S.ground.from;
    const goes = tiled
      ? Math.hypot(gx, gz) > S.from && (this.gravity || chute)
      : !this.gravity
        ? false
        : this.slip
          ? Math.hypot(gx, gz) > S.ground.keeps
          : this.bank(gx, gz, from);
    const steep = Math.hypot(gx, gz);
    const push = Math.hypot(wx, wz);
    if (this.slip && !tiled) {
      // Up against something they have stopped, however hard they lean on it.
      const {x: vx, z: vz} = doing.velocity;
      this.slip.clampLength(0, Math.hypot(vx, vz) + 1);
    }
    // Once they are going they go on to the very bottom of it.
    if (goes) {
      const up = (wx * gx + wz * gz) / steep;
      this.stood += dt;
      if (!sits && push > 0.15 && (!this.slip || up > -0.3 * push)) {
        // They can always get up and run, up it or down.
        this.slip = null;
        this.stood = 0;
      } else if (sits || this.slip || this.stood > S.after) {
        this.slip ??= new THREE.Vector2(velocity.x, velocity.z);
        const pull = (S.faster * steep) / (1 + steep * steep);
        this.slip.x -= (gx / steep) * pull * dt;
        this.slip.y -= (gz / steep) * pull * dt;
        this.slip.x += wx * S.steer * dt;
        this.slip.y += wz * S.steer * dt;
        this.slip.multiplyScalar(Math.exp(-S.rubs * dt));
        if (!sits && !tiled) {
          const fast = this.slip.length();
          const left = fast - S.ground.drags * dt;
          if (left < 0.3 && steep < S.ground.from) {
            this.slip = null;
          } else {
            this.slip.setLength(Math.max(left, 0.01));
          }
        }
      }
    } else {
      this.stood = 0;
      if (this.slip && this.grounded) {
        // Off the end of it, on the flat.
        const fast = this.slip.length();
        const left = fast - (tiled ? S.stops : S.ground.stops) * dt;
        if (left < 1 || push > 0.15) {
          this.slip = null;
        } else {
          this.slip.multiplyScalar(left / fast);
        }
      }
    }
    if (this.slip) {
      this.slide = null;
      doing.skid = false;
      doing.slope += (Math.atan(steep) - doing.slope) * (1 - Math.exp(-6 * dt));
      velocity.set(this.slip.x, 0, this.slip.y);
      // Unless there is a finger looking round.
      if (this.slip.length() > S.follows.over && this.fingers.size === 0) {
        const turn = Math.atan2(-this.slip.x, -this.slip.y) - this.yaw;
        this.yaw +=
          Math.atan2(Math.sin(turn), Math.cos(turn)) *
          (1 - Math.exp(-S.follows.rate * dt));
      }
    }
  }

  /** Digs their heels in if they have just been let go of at full speed, and
   *  slides them to a stop. */
  private stepSlide(loose: boolean, lift: number, dt: number): void {
    const {velocity, doing} = this;
    const foot = this.standing && doing.way === "foot" && this.grounded;
    if (!this.slide && loose && foot && !this.hold && !this.riding) {
      // By how they were really going: not if a wall has stopped them.
      const {x, z} = doing.velocity;
      const fast = Math.hypot(x, z);
      if (fast > SKID.from) {
        this.dig(x / fast, z / fast, fast, SKID.brake);
      }
    }
    const s = this.slide;
    if (s) {
      s.since += dt;
      s.fast = Math.max(0, s.fast - s.brake * dt);
      if (s.fast === 0) {
        s.still += dt;
      }
      if (
        !foot ||
        this.hold ||
        this.dressing ||
        lift !== 0 ||
        s.still > SKID.rest ||
        (!loose && s.since > SKID.least)
      ) {
        this.slide = null;
      } else {
        if (s.fast > 0 && this.stopped(s.x, s.z, 0.4 + s.fast * dt)) {
          // Up against a wall.
          s.fast = 0;
        }
        velocity.set(s.x * s.fast, 0, s.z * s.fast);
        doing.pace = 0;
      }
    }
    doing.skid = this.slide !== null;
  }

  /** Whether there is a wall that close. By the higher of the ground here and
   *  there, or going uphill every kerb would be one. */
  private stopped(x: number, z: number, reach: number): boolean {
    const {x: ax, z: az, y} = this.position;
    const bx = ax + x * reach;
    const bz = az + z * reach;
    const on = Math.max(this.under(ax, az, y), this.under(bx, bz, y));
    return lowWalls.crossed(ax, az, bx, bz, on + HOP.least, this.found);
  }

  /** Whether a hedge or a wall is close behind them, where the camera would
   *  be if it came down low. */
  private hedged(back: number): boolean {
    const {x, y, z} = this.position;
    const bx = x + Math.sin(this.yaw) * back;
    const bz = z + Math.cos(this.yaw) * back;
    const above = y - FLY.eyeHeight + HOP.least;
    return lowWalls.crossed(x, z, bx, bz, above, this.found);
  }

  private dig(x: number, z: number, fast: number, brake: number): void {
    this.slide = {x, z, fast, brake, since: 0, still: 0};
  }

  private letGo(): void {
    this.swinging = this.swung = 0;
    this.pushed = null;
  }

  /**
   * Brings the camera round behind them as they go, over a couple of seconds.
   *
   * The stick is pushed the way it looks on the screen, so turning the view
   * would turn them too, and they would go round in circles for ever with the
   * camera after them. So while it is held they keep to the way they set off,
   * and a new push goes by the view as it is by then.
   */
  private swing(fwd: number, side: number, dt: number): void {
    const {turn, turnMost, turnEase, newPush, pushEase} = FOLLOW.swing;
    if (Math.hypot(fwd, side) < 0.15) {
      this.letGo();
      return;
    }
    const push = Math.atan2(side, fwd);
    const moved = this.pushed === null ? 0 : angle(push - this.pushed);
    if (this.pushed === null || Math.abs(moved) > newPush) {
      this.pushed = push;
      this.swung = 0;
    } else {
      // A thumb that rolls slowly round is steering, and not a new push.
      this.pushed += moved * (1 - Math.exp(-pushEase * dt));
    }
    const {velocity, yaw} = this.doing;
    const moving =
      this.climber.out !== null ||
      velocity.x * velocity.x + velocity.z * velocity.z > 0.09;
    // Whoever is dragging the view has it where they want it.
    let off = moving && this.fingers.size === 0 ? angle(yaw - this.yaw) : 0;
    // Straight back is as far one way as the other: keep to the first.
    if (Math.abs(off) > 2.6 && off * this.swinging < 0) {
      off += Math.sign(this.swinging) * Math.PI * 2;
    }
    const want = THREE.MathUtils.clamp(off * turn, -turnMost, turnMost);
    this.swinging += (want - this.swinging) * (1 - Math.exp(-turnEase * dt));
    this.yaw += this.swinging * dt;
    this.swung += this.swinging * dt;
  }

  /** Slowly down into soft grain while they stand on it, and up again as they
   *  wade. Only what is drawn goes down: their feet are still on top of it, until
   *  it has gone over their head, and then they drop out of the bottom. */
  private sink(along: number, climbing: boolean, dt: number): void {
    const {x, y, z} = this.position;
    const on =
      this.grounded &&
      !climbing &&
      !this.riding &&
      !this.driven &&
      soft.under(x, y - FLY.eyeHeight, z);
    const wades = along > 0.5 && this.sunk < GRAIN.under;
    const to = !on ? 0 : wades ? GRAIN.wades : GRAIN.deep;
    this.sunk =
      this.sunk < to
        ? Math.min(
            to,
            this.sunk + GRAIN.sinks * (1 + GRAIN.faster * this.sunk) * dt,
          )
        : // Out of it altogether, there is nothing to hold them down.
          Math.max(to, this.sunk - GRAIN.rises * (on ? 1 : 4) * dt);
    const out =
      this.sunk >= GRAIN.deep ? soft.outOf(x, y - FLY.eyeHeight, z) : null;
    if (out) {
      this.dropOut(out);
    }
  }

  /** Out of the bottom of what they sank in, to fall from there. */
  private dropOut(out: Out): void {
    const {position, doing} = this;
    this.sunk = 0;
    position.set(out.x, out.y - GRAIN.tall + FLY.eyeHeight, out.z);
    this.was.copy(position);
    this.from.copy(position);
    this.velocity.set(0, 0, 0);
    this.lag.set(0, 0, 0);
    this.hop = null;
    this.slip = null;
    this.letGo();
    this.grounded = false;
    this.falling = 0;
    // The camera is there as well at once, looking along under it, as there is a
    // wall close by to each side.
    // And it is down where they will land, to see them come.
    const ground = this.floor();
    this.eased = ground + FLY.eyeHeight;
    this.reach = 1;
    const {x, z} = out.way;
    const by = Math.sin(this.yaw) * x + Math.cos(this.yaw) * z < 0 ? -1 : 1;
    const yaw = Math.atan2(x * by, z * by);
    doing.yaw += yaw - this.yaw;
    this.yaw = yaw;
    this.onSift(new THREE.Vector3(out.x, out.y, out.z), ground);
  }

  /** Stand them on whatever is under them, or let them fall to it, and put
   *  the camera behind them. */
  private place(dt: number): void {
    this.keepIn();
    const {position, doing} = this;
    const floor = this.floor() + FLY.eyeHeight;
    const water = floor - FLY.eyeHeight <= PERSON.floats + 0.12;
    const along = Math.hypot(this.velocity.x, this.velocity.z);
    const {climber} = this;
    const climbing = climber.out !== null;
    if (this.standing && !climbing) {
      this.shoot(floor, dt);
    }
    const {hop} = this;
    this.shot &&= hop !== null && this.standing;
    if (climbing) {
      // Where it has them.
    } else if (hop && this.standing) {
      this.grounded = false;
      const by = hop.up * dt - (hop.pull * dt * dt) / 2;
      if (this.hero && by > 0) {
        // Not up through a ceiling.
        const {y} = position;
        const up = this.probe.set(0, by, 0);
        this.glider.move(position, up, this.radius(), false, 0);
        if (position.y - y < by * 0.5) {
          hop.up = 0;
        }
      } else {
        position.y += by;
      }
      hop.up -= hop.pull * dt;
      // As they come down it is a fall like any other.
      this.falling = Math.max(0, -hop.up);
      if (hop.up < 0) {
        if (!this.shot) {
          hop.pull = Math.max(HOP.gravity, hop.pull * 0.9);
        }
        if (position.y <= floor) {
          this.hop = null;
        }
      }
    } else if (this.standing) {
      const drop = position.y - floor;
      if (this.grounded && drop > CANNON.from && water && along > CANNON.run) {
        this.falling = -CANNON.hop;
      }
      this.falling = Math.min(
        this.gravity ? CLIMB.falls : Infinity,
        this.falling + PERSON.gravity * dt,
      );
      if (drop > PERSON.hug * (this.slip ? 2 : 1)) {
        position.y = Math.max(floor, position.y - this.falling * dt);
        this.grounded = false;
      } else {
        position.y = floor;
      }
    }
    if (this.standing && !water && !climbing) {
      this.clearOf(floor);
    }
    const over = water && !this.standing && !this.diving && !this.swoop;
    if (over && along > SKIM.slow && position.y < SKIM.low) {
      position.y = Math.max(
        position.y,
        Math.min(SKIM.low, this.from.y + SKIM.rise * dt),
      );
    }
    doing.skim +=
      ((over
        ? THREE.MathUtils.smoothstep(-position.y, -SKIM.high, -SKIM.low - 0.3) *
          THREE.MathUtils.smoothstep(along, SKIM.slow, SKIM.quick)
        : 0) -
        doing.skim) *
      (1 - Math.exp(-SKIM.ease * dt));
    if (!climbing) {
      position.y = THREE.MathUtils.clamp(position.y, floor, FLY.ceiling);
    }
    doing.landed += dt;
    this.wet += dt;
    if (
      position.y <= floor &&
      !this.swoop &&
      !this.skimming &&
      !climbing &&
      (this.lift <= 0 || this.gravity)
    ) {
      if (!this.standing) {
        this.touchDown(floor);
      } else if (water && !this.grounded && this.falling > CANNON.least) {
        if (this.leapt && !this.hero) {
          if (!this.handsIn) {
            this.splash(SWIM.splash.back);
          }
          if (doing.header.much > 0.5) {
            this.headIn = 0;
          }
        } else {
          this.plunge(this.falling);
        }
      } else if (this.gravity && !this.riding && this.falling > CLIMB.hard) {
        this.thud(this.falling, floor - FLY.eyeHeight);
      }
      this.standing = true;
    }
    if (climbing || (position.y <= floor && !this.hop)) {
      this.hero = false;
    }
    if (position.y <= floor && !climbing) {
      this.grounded = true;
      this.leapt = false;
      this.falling = 0;
    }
    this.was.copy(position);

    this.sink(along, climbing, dt);

    const size = this.size();
    doing.size = size;
    doing.feet.copy(position);
    doing.feet.y -= this.sunk;
    // What is drawn bigger is drawn bigger from the eyes down.
    doing.feet.y -= FLY.eyeHeight * size;
    // Falling any distance looks like flying: only right by it is it a floor.
    const {out} = climber;
    const near = climber.nearer * Math.max(0, this.radius() - CLIMB.close);
    const ease = 1 - Math.exp(-CLIMB.settles * dt);
    this.cling.x += (-(out?.x ?? 0) * near - this.cling.x) * ease;
    this.cling.y += (-(out?.z ?? 0) * near - this.cling.y) * ease;
    doing.feet.x += this.cling.x;
    doing.feet.z += this.cling.y;
    this.tipOver(dt);
    doing.way = climbing
      ? "climb"
      : !this.standing || (position.y > floor + 1 && (!hop || this.hero))
        ? "air"
        : water && !(hop && position.y > floor + SWIM.clear)
          ? "swim"
          : "foot";
    if (dt > 0) {
      // As they really went, or legs would run on the spot against a wall.
      doing.velocity.copy(position).sub(this.from).divideScalar(dt);
    }
    doing.falls =
      this.gravity &&
      !this.riding &&
      doing.way === "air" &&
      !this.hero &&
      !this.swoop;
    doing.slip += ((this.slip ? 1 : 0) - doing.slip) * (1 - Math.exp(-9 * dt));
    const {velocity} = doing;
    const fast = this.diving ? -this.velocity.y : 0;
    doing.dive +=
      ((this.diving ? 1 : 0) - doing.dive) * (1 - Math.exp(-5 * dt));
    doing.stoop +=
      ((this.stooping && this.winging ? 1 : 0) - doing.stoop) *
      (1 - Math.exp(-dt / WINGS.dive.folds));
    doing.soar +=
      ((this.soars > WINGS.soar.held && this.winging ? 1 : 0) - doing.soar) *
      (1 - Math.exp(-dt / WINGS.soar.turns));
    doing.hop += ((this.hop ? 1 : 0) - doing.hop) * (1 - Math.exp(-20 * dt));
    doing.launch +=
      ((this.launched < Infinity ? 1 : 0) - doing.launch) *
      (1 - Math.exp(-(this.launched < Infinity ? 14 : 3) * dt));
    const plunges = this.hero && this.falling > 0;
    if ((this.diving || plunges) && doing.way === "air") {
      // Time to get their feet under them, or not yet.
      const down = this.diving ? fast : this.falling;
      const left = (position.y - floor) / Math.max(1, down);
      doing.landed = left < DIVE.ready && !water ? -left : Infinity;
    } else if (doing.landed < 0) {
      doing.landed = Infinity;
    }
    const falls = this.diving
      ? (position.y - floor) / Math.max(1, fast) < CANNON.ready
      : this.standing && !this.grounded && this.falling > 2 - CANNON.hop;
    const heads = this.headFirst(floor, dt);
    doing.tuck +=
      ((!heads && (this.wet < DIVE.under * 0.6 || (water && falls)) ? 1 : 0) -
        doing.tuck) *
      (1 - Math.exp(-14 * dt));
    this.ducked += dt;
    const {under, deep} = WINGS.dive.water;
    if (this.riding && this.ducked < under) {
      // Down at once, and up again slowly.
      const t = Math.sqrt(this.ducked / under);
      doing.feet.y -= deep * Math.sin(Math.PI * t);
    }
    if (this.wet < CANNON.hollow.lasts) {
      // At the bottom of the hollow they made, and then up on the spout; or
      // less so, if they have swum away from it.
      const dx = position.x - this.struck.x;
      const dz = position.z - this.struck.z;
      doing.feet.y +=
        hollowAt(this.wet, this.struck.power) *
        (this.riding ? WINGS.dive.water.follows : 1) *
        Math.exp(-(dx * dx + dz * dz) / 2);
    }
    if (this.dressing) {
      doing.yaw = this.yaw + Math.PI + this.spin;
    } else if (out) {
      doing.yaw = Math.atan2(out.x, out.z);
    } else if (this.errand?.search && !this.errand.way.length && !this.slide) {
      // The way there may take a moment to find. They turn to look at the
      // place at once, or it would seem that nobody had heard.
      const {to} = this.errand;
      doing.yaw = Math.atan2(position.x - to.x, position.z - to.z);
    } else if (velocity.x * velocity.x + velocity.z * velocity.z > 0.09) {
      doing.yaw = Math.atan2(-velocity.x, -velocity.z);
    }
    this.follow(dt, size);
  }

  /** Out of the water and back into it is a dive, as it is from up in the air, over the top and in with
   *  their hands first; unless it is dry where they are to come down. `floor`
   *  is where their eyes would be there. Whether it is
   *  one, or is about to be. */
  private headFirst(floor: number, dt: number): boolean {
    const {hop, position, velocity, doing} = this;
    const {turns, over, bends, touches, under, deep, eases} = SWIM.dive;
    const {lerp, smoothstep} = THREE.MathUtils;
    const {header} = doing;
    this.headIn += dt;
    const leaps = this.leapt && hop !== null && !this.hero && !this.riding;
    let into = false;
    let dives = false;
    if (leaps) {
      const {up, pull} = hop;
      const high = Math.max(0, position.y - floor);
      const left =
        (up + Math.sqrt(Math.max(0, up * up + 2 * pull * high))) / pull;
      const x = position.x + velocity.x * left;
      const z = position.z + velocity.z * left;
      const wet = (y: number): boolean => y <= PERSON.floats + 0.12;
      into = wet(floor - FLY.eyeHeight) && wet(this.under(x, z, position.y));
      const share = (this.sprang - up) / (2 * this.sprang);
      const turned = smoothstep(share, ...(turns as [number, number]));
      header.over = lerp(over[0], over[1], turned);
      header.bent = bends * Math.sin(Math.PI * turned);
      if (into && !this.handsIn && up < 0 && high < touches) {
        this.handsIn = true;
        this.splash(SWIM.splash.back);
      }
    } else if (this.headIn >= under && (this.diving || !this.grounded)) {
      // Down from high up: straightened out for it just before the water.
      const left = position.y - floor;
      const fast = this.diving ? -velocity.y : this.falling;
      const lands = this.diving
        ? fast
        : Math.sqrt(fast * fast + 2 * PERSON.gravity * Math.max(0, left));
      const wet = floor - FLY.eyeHeight <= PERSON.floats + 0.12;
      const falls = this.diving || (this.standing && !this.riding);
      // Nor do they tuck up first, if that is how it is to end.
      dives = wet && falls && fast > 0 && lands > CANNON.heads;
      into = dives && left / fast < CANNON.ready;
      if (into) {
        header.over = over[1];
        header.bent = 0;
      }
    } else if (this.headIn < under && doing.way === "swim") {
      into = true;
      const k = smoothstep(this.headIn, 0.1, under);
      header.over = lerp(over[1], over[2], k);
      header.bent = 0;
    }
    header.much += ((into ? 1 : 0) - header.much) * (1 - Math.exp(-eases * dt));
    const dips =
      this.headIn < under
        ? deep * Math.sin((Math.PI * this.headIn) / under)
        : 0;
    this.dips += (dips - this.dips) * (1 - Math.exp(-20 * dt));
    doing.feet.y -= this.dips;
    return into || dives;
  }

  /** The ground feels it, if they stay down on one knee. */
  private shake(dt: number): void {
    const {tremor} = this.doing;
    if (this.knelt > 0 || this.doing.way === "swim") {
      this.waited = 0;
      tremor.power *= Math.exp(-TREMOR.stops * dt);
      if (tremor.power < 0.01) {
        tremor.power = 0;
      }
      return;
    }
    if (this.waited === 0) {
      const {x, y, z} = this.position;
      const feet = y - FLY.eyeHeight;
      tremor.at.set(x, feet, z);
      tremor.on = this.footing.underfoot(x, z, feet);
      // Beside a wall or the edge of a quay that is not the lie of the land.
      const lean = (dx: number, dz: number): number => {
        const up =
          this.under(x + dx, z + dz, y) - this.under(x - dx, z - dz, y);
        return Math.abs(up) < 0.8 ? up : 0;
      };
      tremor.lean.set(lean(0.5, 0), lean(0, 0.5));
    }
    this.waited += dt;
    tremor.power = Math.max(
      tremor.power,
      THREE.MathUtils.smoothstep(this.waited, TREMOR.from, TREMOR.full),
    );
  }

  /** The same for the water, if down is held while they swim. */
  private stir(held: boolean, dt: number): void {
    const {doing} = this;
    const {from, full, stops} = SWIM.stir;
    if (held && doing.way === "swim") {
      this.stirred += dt;
      doing.stir = Math.max(
        doing.stir,
        THREE.MathUtils.smoothstep(this.stirred, from, full),
      );
      return;
    }
    this.stirred = 0;
    doing.stir *= Math.exp(-stops * dt);
    if (doing.stir < 0.01) {
      doing.stir = 0;
    }
  }

  /** Up is pressed, where there is gravity. Once they have knelt for it, or
   *  twice over, it is a great leap; but only from the ground, or it would be
   *  flying. */
  private spring(twice: boolean): void {
    const {doing} = this;
    if (this.hero || !this.hop || !(twice || this.primed)) {
      return;
    }
    this.launch(twice);
    const pull = HOP.gravity;
    this.hop = {up: Math.sqrt(2 * pull * CLIMB.hero.high), pull};
    this.hero = true;
    this.knelt = doing.landed = Infinity;
  }

  /** The same to a place that was tapped: high enough to go over whatever is on
   *  the way, and higher the further it is. False if they are not ready to. */
  private leapTo(target: THREE.Vector3): boolean {
    const {position, footing, solids} = this;
    if (
      !this.gravity ||
      this.riding ||
      this.dressing ||
      this.hold ||
      this.readied > LAUNCH.taps ||
      !this.grounded
    ) {
      return false;
    }
    const {high, aimed} = CLIMB.hero;
    const {x, z} = target;
    const roof = solids.topNear(x, z, 0.01);
    const floor = Math.max(
      this.groundAt(x, z),
      footing.deck(x, z, target.y + 1),
    );
    const to = new THREE.Vector3(x, Math.max(PERSON.floats, floor, roof), z);
    // A tap on a wall is for the foot of it, and one on a roof is for the roof.
    const foot =
      roof > target.y + 1 || (roof < floor && floor > 0)
        ? this.footOf(target)
        : null;
    if (foot) {
      to.set(foot.x, foot.y, foot.z);
    }
    to.y += FLY.eyeHeight;
    const far = Math.hypot(to.x - position.x, to.z - position.z);
    const over = Math.max(0, to.y - position.y) + aimed.over;
    const up = Math.min(aimed.most, Math.max(high, far * aimed.rises, over));
    this.stopErrand();
    this.launch();
    const pull = HOP.gravity;
    this.hop = {up: Math.sqrt(2 * pull * Math.max(up, over)), pull};
    this.slip = null;
    this.hero = true;
    this.knelt = this.readied = this.doing.landed = Infinity;
    this.aimed = {from: position.clone(), to, t: 0};
    return true;
  }

  /** Keeps a leap on its way to where it was sent, until it is down or they
   *  steer it themselves. */
  private steerLeap(pushed: boolean, dt: number): void {
    const {aimed, hop, position, velocity} = this;
    if (!aimed || dt <= 0) {
      return;
    }
    if (!this.hero || pushed) {
      this.aimed = null;
      return;
    }
    // How long there is left of it: up, over, and down to that height.
    const up = hop ? hop.up : -this.falling;
    const left = fallTime(up, position.y - aimed.to.y);
    aimed.t = Math.min(1, aimed.t + ((1 - aimed.t) * dt) / Math.max(dt, left));
    // Most of the way is gone up high, so that it goes up from beside a house
    // and comes down beside one, and through neither.
    const k = THREE.MathUtils.smootherstep(aimed.t, 0, 1);
    const {from, to} = aimed;
    velocity.x = (from.x + (to.x - from.x) * k - position.x) / dt;
    velocity.z = (from.z + (to.z - from.z) * k - position.z) / dt;
  }

  /** Up off one knee, or with up pressed twice, and gone. */
  private launch(twice = false): void {
    this.launched = 0;
    this.charged = 0;
    this.whole = false;
    const {x, y, z} = this.position;
    let feet = y - FLY.eyeHeight;
    // The first press has them off the ground already.
    if (twice) {
      const ground = this.floor();
      if (feet - ground > LAUNCH.near) {
        this.onRush();
        return;
      }
      feet = ground;
    }
    // There is no dust to blow about at the bottom of the harbour.
    const wet = feet <= PERSON.floats + 0.12;
    this.blown = wet ? 0 : Infinity;
    this.onBang(
      {
        at: new THREE.Vector3(x, wet ? 0 : feet, z),
        on: wet ? "water" : this.footing.underfoot(x, z, feet),
        power:
          LAUNCH.power *
          (1 +
            TREMOR.bang * Math.max(this.doing.tremor.power, this.doing.stir)),
      },
      true,
    );
  }

  /** The end of a fall: with a bang, if it was a fast one. */
  private touchDown(floor: number): void {
    const fast = -this.velocity.y;
    this.sinking = 0;
    if (this.flies) {
      if (floor - FLY.eyeHeight > PERSON.floats + 0.12) {
        return;
      }
      if (this.stooping && fast > CANNON.least) {
        this.ducked = 0;
        this.plunge(fast);
      } else {
        this.splash(SWIM.splash.back);
      }
      return;
    }
    if (!this.diving || fast < DIVE.gentle) {
      this.diving = false;
      return;
    }
    this.diving = false;
    this.velocity.set(0, 0, 0);
    const {x, z} = this.position;
    const y = floor - FLY.eyeHeight;
    const wet = y <= PERSON.floats + 0.12;
    if (wet) {
      this.plunge(fast);
      return;
    }
    this.doing.landed = 0;
    this.onBang(
      {
        at: new THREE.Vector3(x, y, z),
        on: this.footing.underfoot(x, z, y),
        power:
          0.7 + 0.6 * THREE.MathUtils.smoothstep(fast, DIVE.gentle, DIVE.hard),
      },
      false,
    );
  }

  /** A long way down on to their feet. */
  private thud(fast: number, y: number): void {
    const {x, z} = this.position;
    this.velocity.set(0, 0, 0);
    this.slip = null;
    this.doing.landed = 0;
    this.onBang(
      {
        at: new THREE.Vector3(x, y, z),
        on: this.footing.underfoot(x, z, y),
        power: this.hero
          ? CLIMB.hero.bang
          : 0.3 + 0.5 * THREE.MathUtils.smoothstep(fast, 13, CLIMB.falls),
      },
      false,
    );
  }

  /** Out of the water, or back into it. */
  private splash(power: number): void {
    const {x, z} = this.position;
    this.onSplash(new THREE.Vector3(x, 0, z), power);
  }

  /** Into the water in a ball, or head first, from high enough for a big
   *  splash either way. */
  private plunge(fast: number): void {
    this.wet = 0;
    if (this.doing.header.much > 0.5) {
      this.headIn = 0;
    }
    this.velocity.set(0, 0, 0);
    const {x, z} = this.position;
    const [least, most] = CANNON.power;
    const power = THREE.MathUtils.lerp(
      least,
      most,
      THREE.MathUtils.smoothstep(fast, CANNON.least, CANNON.fastest),
    );
    Object.assign(this.struck, {x, z, power});
    this.onBang({at: new THREE.Vector3(x, 0, z), on: "water", power}, false);
  }

  /** Puts them on their feet somewhere, facing the way the camera does: on
   *  the ground, or up on whatever is no higher than `most`. */
  standAt(x: number, z: number, yaw: number, most = -Infinity): void {
    this.riding = false;
    this.driven = null;
    this.floats = this.sails = this.crews = null;
    this.leaveRide();
    this.swoop = null;
    this.stopErrand();
    this.diving = false;
    this.climber.letGo();
    this.slip = null;
    this.doing.bench = null;
    this.doing.cuddle = this.doing.pets = false;
    this.waits = 0;
    this.hero = false;
    this.aimed = null;
    this.readied = Infinity;
    this.velocity.set(0, 0, 0);
    this.hop = null;
    this.letGo();
    this.yaw = this.doing.yaw = yaw;
    this.pitch = -0.1;
    const from = Math.max(this.groundAt(x, z) + 1, most);
    const y = this.under(x, z, from + FLY.eyeHeight);
    this.position.set(x, y + FLY.eyeHeight, z);
    this.was.copy(this.position);
    this.eased = this.position.y;
    this.falling = 0;
    this.standing = this.grounded = true;
  }

  /** Where they are, for a link to it. */
  get whereabouts(): Whereabouts {
    const {x, y, z} = this.position;
    const flies = !this.standing;
    return {
      x,
      z,
      yaw: this.yaw,
      flies,
      y: flies ? y : this.doing.feet.y,
      pitch: this.pitch,
      zoom: this.zoomed * (this.reads ? READS.near : 1),
      unseen: this.bare,
    };
  }

  /** To where a link says, to see just what was seen from there: in the air if
   *  it was made there, unless there is gravity, and otherwise on their feet. */
  goBack(to: Whereabouts): void {
    const {x0, z0, x1, z1} = this.within(BARRIER.short + 0.5);
    const x = THREE.MathUtils.clamp(to.x, x0, x1);
    const z = THREE.MathUtils.clamp(to.z, z0, z1);
    const {y, yaw, flies} = to;
    if (y !== null && flies && !this.gravity) {
      this.standAt(x, z, yaw);
      this.standing = this.grounded = false;
      this.position.y = Math.max(y, this.surfaceAt(x, z) + FLY.eyeHeight);
      this.glider.settle(this.position, this.radius());
      this.was.copy(this.position);
      this.from.copy(this.position);
      this.eased = this.position.y;
    } else {
      const high = flies ? null : y;
      const ground = this.groundAt(x, z);
      // Only roughly where, and that may be in a house or in the sea.
      const spot =
        high === null && !this.walk(x, z, ground)
          ? this.footNear([x, 0, z + 1], [x, ground, z])
          : null;
      if (spot) {
        this.putAt(spot, yaw);
      } else {
        this.standAt(x, z, yaw, high === null ? undefined : high + 0.2);
      }
    }
    if (to.pitch !== null) {
      this.pitch = THREE.MathUtils.clamp(to.pitch, ...FLY.nod);
    }
    if (to.zoom !== null) {
      const [near, far] = FLY.zoom;
      this.zoomed = THREE.MathUtils.clamp(to.zoom, near * READS.near, far);
      this.zooming = this.zoomed;
      this.reads = false;
      this.drawn = 0;
    }
  }

  /** Puts whatever they are driving or riding somewhere, with them still on
   *  it. */
  restart(x: number, y: number, z: number, yaw: number): void {
    const {driven} = this;
    if (driven) {
      driven.put(x, y, z, yaw);
      this.standAt(x, z, yaw, y);
      this.driven = driven;
      this.lag.set(0, 0, 0);
    } else if (this.riding) {
      this.putAt({x, y, z}, yaw);
      this.lag.set(0, 0, 0);
    }
  }

  /** The same, with whatever they are on. */
  private putAt({x, y, z}: Spot, yaw: number): void {
    const {riding, driven, floats} = this;
    driven?.put(x, y, z, yaw);
    this.standAt(x, z, yaw, y);
    this.riding = riding;
    this.driven = driven;
    if (floats) {
      floats.put(x, y + BALLOON.arrives, z);
      this.floats = floats;
      this.lag.set(0, 0, 0);
    }
  }

  /** Puts them down anywhere at all that has room for them and something to
   *  look at. `roads` is x and z, over and over, of places along the roads.
   *  False if nowhere was found, and they are where they were. */
  lucky(roads: ArrayLike<number>): boolean {
    const {position, bounds, probe} = this;
    const mounted = this.riding || this.driven !== null;
    const between = (a: number, b: number): number =>
      a + Math.random() * (b - a);
    for (let k = 0; k < LUCKY.tries; k++) {
      let x = between(bounds.x0, bounds.x1);
      let z = between(bounds.z0, bounds.z1);
      if (Math.random() < LUCKY.byRoad) {
        const n = Math.floor((Math.random() * roads.length) / 2) * 2;
        x = roads[n] + between(-LUCKY.aside, LUCKY.aside);
        z = roads[n + 1] + between(-LUCKY.aside, LUCKY.aside);
      }
      if (Math.hypot(x - position.x, z - position.z) < LUCKY.away) {
        continue;
      }
      const spot = this.walk(x, z, this.footing.ground(x, z));
      if (!spot || spot.y < 0.5 || bushes.near(spot.x, spot.z, 0.6)) {
        continue;
      }
      if (mounted && !this.roomy(spot)) {
        continue;
      }
      // They face whichever way they can see the furthest, of a few.
      let [best, yaw] = [0, 0];
      const turn = Math.random() * Math.PI * 2;
      for (let w = 0; w < 8; w++) {
        const a = turn + (w / 8) * Math.PI * 2;
        let far = 0;
        while (far < LUCKY.sees * 2) {
          const px = spot.x - Math.sin(a) * (far + 2);
          const pz = spot.z - Math.cos(a) * (far + 2);
          const eyes = spot.y + FLY.eyeHeight + 0.4;
          probe.set(px, eyes, pz);
          if (
            this.footing.ground(px, pz) > eyes ||
            stems.near(px, pz, 0.6) ||
            bushes.near(px, pz, 0) ||
            !this.solids.free(probe, 0.4)
          ) {
            break;
          }
          far += 2;
        }
        if (far > best && this.roomBehind(spot, a)) {
          [best, yaw] = [far, a];
        }
      }
      if (best >= LUCKY.sees) {
        this.putAt(spot, yaw);
        return true;
      }
    }
    return false;
  }

  /** Whether the camera has room behind somebody facing that way, with no wall
   *  or bank at their back and no leaves in front of it. */
  private roomBehind({x, y, z}: Spot, yaw: number): boolean {
    const {probe} = this;
    for (const share of [0.5, 1, 1.3]) {
      const px = x + Math.sin(yaw) * FOLLOW.back * share;
      const pz = z + Math.cos(yaw) * FOLLOW.back * share;
      probe.set(px, y + FLY.eyeHeight + FOLLOW.up, pz);
      if (
        this.footing.ground(px, pz) > y + 1 ||
        stems.near(px, pz, LUCKY.leaves) ||
        bushes.near(px, pz, 0.8) ||
        !this.solids.free(probe, FOLLOW.clear)
      ) {
        return false;
      }
    }
    return true;
  }

  /** To look at a place from somewhere: from the air, or from the ground on
   *  that side of it if they cannot fly. A horse or the kart cannot either,
   *  whatever was chosen for them: whichever they are on goes there too. */
  visit(
    from: readonly [number, number, number],
    at: readonly [number, number, number],
    stand?: Stand,
  ): void {
    const {riding, driven} = this;
    const up = riding || driven !== null;
    if (this.floats) {
      const [x, y, z] = from;
      this.putAt(
        {x, y: y - BALLOON.arrives, z},
        Math.atan2(x - at[0], z - at[2]),
      );
      return;
    }
    if (stand && !up) {
      this.standAt(...stand.at, stand.yaw);
      this.pitch = READS.pitch;
      this.reads = true;
      this.drawn = READS.near - 1;
      return;
    }
    const spot =
      (up && this.footNear(from, at, true)) ||
      (up || this.gravity ? this.footNear(from, at) : null);
    if (spot) {
      this.putAt(spot, Math.atan2(spot.x - at[0], spot.z - at[2]));
      return;
    }
    this.lookFrom(...from, ...at);
  }

  /** The nearest dry ground to a place, or bridge, on one side of it, with nothing right
   *  in front of whoever stands there or right behind them; or on every side,
   *  with somewhere `wide` to go for whatever they are on. */
  private footNear(
    from: readonly [number, number, number],
    at: readonly [number, number, number],
    wide = false,
  ): Spot | null {
    const {probe} = this;
    const facing = Math.atan2(from[2] - at[2], from[0] - at[0]);
    const [near, far] = CLIMB.stand;
    for (let r = near; r <= far; r += 2) {
      for (const turn of CLIMB.turns) {
        const cos = Math.cos(facing + turn);
        const sin = Math.sin(facing + turn);
        const x = at[0] + cos * r;
        const z = at[2] + sin * r;
        const deck = this.footing.deck(x, z, at[1] + 12);
        const spot = this.walk(x, z, Math.max(this.footing.ground(x, z), deck));
        if (!spot || spot.y < 0.5) {
          continue;
        }
        const open = [-8, -4, 0, 4].every(d => {
          probe.set(x + cos * d, spot.y + FLY.eyeHeight, z + sin * d);
          return this.solids.free(probe, BUMP.closest);
        });
        if (open && (!wide || this.roomy(spot))) {
          return spot;
        }
      }
    }
    return null;
  }

  /** Whether a horse or the kart could set off from there whichever way it
   *  liked: nothing but level, dry ground for a little way all round. */
  private roomy({x, y, z}: Spot): boolean {
    const {probe} = this;
    const {out, round, step, body} = MOUNTED.room;
    for (const far of out) {
      for (let k = 0; k < round; k++) {
        const a = (k / round) * Math.PI * 2;
        const px = x + Math.sin(a) * far;
        const pz = z + Math.cos(a) * far;
        const floor = this.under(px, pz, y + FLY.eyeHeight);
        probe.set(px, floor + body, pz);
        if (
          floor < 0.5 ||
          Math.abs(floor - y) > step * far ||
          !this.solids.free(probe, body) ||
          lowWalls.crossed(x, z, px, pz, y + 0.4, this.found) ||
          stems.near(px, pz, body) ||
          this.driven?.goes(px, floor, pz) === false
        ) {
          return false;
        }
      }
    }
    return true;
  }

  /** Looks down on them for a moment, if they have been sent a long way. All
   *  along the way there is made near while nothing but what is under them is in
   *  view, and then the camera comes back behind them. */
  private survey(dt: number): void {
    const flight = this.swoop?.falling ? null : (this.swoop ?? this.skimming);
    const {up, back} = FLY.survey;
    if (flight !== this.flight) {
      const {x, z} = this.position;
      this.flight = flight;
      this.way = null;
      this.surveys =
        flight !== null &&
        Math.hypot(flight.to.x - x, flight.to.z - z) > this.sharp;
    } else if (this.way) {
      // That has been drawn now.
      this.surveys = false;
    }
    this.surveyed = THREE.MathUtils.clamp(
      this.surveyed + (this.surveys ? dt / up : -dt / back),
      0,
      1,
    );
    if (flight && this.surveys && this.surveyed === 1) {
      this.way = this.wayOf(flight);
    }
  }

  /** What is left of a flight, as places along it. */
  private wayOf(flight: Swoop | Skim): Way {
    const {x, z} = this.position;
    const {to} = flight;
    const long = Math.hypot(to.x - x, to.z - z);
    const parts = Math.ceil(long / FLY.surveyEvery);
    return Array.from({length: parts + 1}, (_, k) => {
      const at = new THREE.Vector3();
      if ("swing" in flight) {
        this.along(flight, flight.t + ((1 - flight.t) * k) / parts, at);
        return at;
      }
      return at.lerpVectors(this.position, to, k / parts);
    });
  }

  /** The way they are being flown, once all along it is to be drawn as if it was
   *  near. */
  get opens(): Way | null {
    return this.way;
  }

  /** Puts the camera behind them, or as far behind as there is room for. */
  private follow(dt: number, size: number): void {
    const {position, camera, solids} = this;
    const k = this.dressed * this.dressed * (3 - 2 * this.dressed);
    const {dress} = FOLLOW;
    const tall = window.innerHeight > window.innerWidth;
    const mix = THREE.MathUtils.lerp;
    this.survey(dt);
    // Over the top of them in a dive, to see where they are going.
    const tops = this.diving;
    this.overhead +=
      ((tops ? 1 : 0) - this.overhead) *
      (1 - Math.exp(-(tops ? DIVE.over : DIVE.back) * dt));
    const high = Math.max(this.overhead, this.surveyed);
    const over = high * high * (3 - 2 * high);
    const up = this.doing.launch;
    const B = BLAST.camera;
    this.blown += dt;
    const looks = this.blown < B.lasts;
    this.looksDown +=
      ((looks ? 1 : 0) - this.looksDown) *
      (1 - Math.exp(-(looks ? B.over : B.back) * dt));
    const H = HORSES.camera;
    const K = this.seenFrom.camera;
    this.driving +=
      ((this.driven ? 1 : 0) - this.driving) * (1 - Math.exp(-3 * dt));
    const rush = this.driven
      ? Math.hypot(this.doing.velocity.x, this.doing.velocity.z) /
        this.seenFrom.engine.most
      : 0;
    this.lag.multiplyScalar(Math.exp(-7 * dt));
    this.probe.set(position.x, position.y + FOLLOW.up + H.up, position.z);
    // Not up into the roof of a stable.
    const above = this.riding && solids.free(this.probe, FOLLOW.clear, false);
    this.high += ((above ? 1 : 0) - this.high) * (1 - Math.exp(-H.ease * dt));
    const hedged = this.slide !== null && this.hedged(FOLLOW.back * size);
    const ease = 1 - Math.exp(-SKID.camera.ease * dt);
    this.lowered += ((this.slide && !hedged ? 1 : 0) - this.lowered) * ease;
    this.raised += ((hedged ? 1 : 0) - this.raised) * ease;
    const pitch = mix(
      mix(
        mix(
          this.pitch +
            LAUNCH.pitch * up +
            WINGS.dive.pitch * this.doing.stoop +
            WINGS.soar.pitch * this.doing.soar +
            SKID.camera.pitch * this.lowered +
            HORSES.surge.pitch * this.doing.surge,
          Math.min(this.pitch, SKID.camera.over),
          this.raised,
        ),
        Math.min(this.pitch, mix(DIVE.pitch, B.pitch, this.looksDown)),
        Math.max(over, this.looksDown),
      ),
      dress.pitch,
      k,
    );
    this.zooming +=
      ((this.roams ? 1 : this.zoomed) - this.zooming) *
      (1 - Math.exp(-FLY.zoomEase * dt));
    const back =
      mix(FOLLOW.back * this.zooming, tall ? dress.backTall : dress.back, k) *
      size *
      (1 + this.drawn) *
      mix(1, H.back, this.high) *
      mix(1, HORSES.surge.back, this.doing.surge) *
      mix(1, K.back, this.driving) *
      mix(1, this.outTo(), this.wide * (1 - k)) *
      mix(1, SKID.camera.off, this.lowered) *
      mix(1, DIVE.off, over) *
      mix(1, LAUNCH.off, up) *
      mix(
        1,
        CANNON.off,
        THREE.MathUtils.smoothstep(this.wet, 0, 0.25) *
          (1 - THREE.MathUtils.smoothstep(this.wet, 1, CANNON.seen)),
      );
    const hurry = THREE.MathUtils.smoothstep(
      -this.velocity.y,
      DIVE.gentle,
      DIVE.most,
    );
    camera.fov =
      VIEW.fov +
      DIVE.wider * over * hurry +
      LAUNCH.wider * up +
      WINGS.dive.wider * this.doing.stoop +
      WINGS.soar.wider * this.doing.soar +
      PERSON.paceWider * this.doing.pace +
      K.wider * rush * rush * this.driving;
    // Nothing is jolted by a kerb, but a long way is not made up slowly.
    const behind = position.y - this.eased;
    const aloft = this.gravity && !this.grounded && !this.climber.out;
    if (aloft) {
      // Up or down as fast as they go then, it is never left far behind.
      const left = behind * Math.exp(-FOLLOW.smooth * dt);
      this.eased =
        position.y - THREE.MathUtils.clamp(left, -FOLLOW.behind, FOLLOW.behind);
    } else {
      this.eased =
        this.standing && Math.abs(behind) < 4
          ? this.eased + behind * (1 - Math.exp(-FOLLOW.smooth * dt))
          : position.y;
    }
    const cos = Math.cos(pitch);
    const dx = Math.sin(this.yaw) * cos;
    const dy = -Math.sin(pitch);
    const dz = Math.cos(this.yaw) * cos;
    // They are looked at in the middle and not over the top of their head.
    this.seated +=
      ((this.doing.cuddle || this.doing.pets || this.doing.bench ? 1 : 0) -
        this.seated) *
      (1 - Math.exp(-3 * dt));
    // On a bench they are a step from where they stood.
    const {bench} = this.doing;
    if (bench) {
      this.lookAt.set(bench.x - position.x, bench.z - position.z);
      this.lookUp = bench.y - (position.y - FLY.eyeHeight) + 0.35;
    } else if (this.doing.cuddle || this.doing.pets) {
      this.lookAt.set(0, 0);
      this.lookUp = this.low.camera.high;
    }
    const y = mix(
      this.eased -
        Math.min(this.sunk, GRAIN.seen) +
        (mix(FOLLOW.up, -0.75, k) -
          LAUNCH.lag * up +
          H.up * this.high * (1 - 1.6 * Math.abs(this.doing.wall))) *
          size +
        this.lookedUp(dt) *
          this.wide *
          (1 - k) *
          Math.min(1, this.zooming) *
          THREE.MathUtils.smoothstep(this.zooming, 0.15, 0.7),
      this.eased + (this.lookUp - FLY.eyeHeight) * size,
      this.seated,
    );
    const ox =
      position.x + this.lag.x + this.outward.x + this.lookAt.x * this.seated;
    const oz =
      position.z + this.lag.z + this.outward.y + this.lookAt.y * this.seated;
    const at = camera.position;
    const lowest = (): number =>
      Math.max(0, this.groundAt(at.x, at.z), this.footing.deck(at.x, at.z, y)) +
      FOLLOW.floor;
    // Whether it can be so much of the way back, the ground before that being
    // so high.
    let before = 0;
    let low = 0;
    const fits = (share: number): boolean => {
      const far = back * share;
      at.set(ox + dx * far, y + dy * far, oz + dz * far);
      low = lowest();
      // Up over the edge of a pier it would see the pier, and not them.
      if (low > at.y && low - before > FOLLOW.ledge) {
        return false;
      }
      at.y = Math.max(at.y, low);
      // On a ride they are in the middle of what is solid to everybody else.
      return (
        this.rides !== null ||
        (solids.free(at, FOLLOW.clear, false) && !this.hidden(at))
      );
    };
    // Back from them a little at a time, until there is something there.
    const steps = 16;
    let room = 0;
    at.set(ox, y, oz);
    before = lowest();
    for (let n = 1; n <= steps; n++) {
      if (!fits(n / steps)) {
        // And then to just where it is, or it would go back by whole steps as
        // they come slowly away from a wall.
        for (let part = 0.5 / steps; part > 0.002; part /= 2) {
          if (fits(room + part)) {
            room += part;
            before = low;
          }
        }
        break;
      }
      before = low;
      room = n / steps;
    }
    this.reach =
      room < this.reach
        ? room
        : this.reach +
          Math.min(
            (room - this.reach) * (1 - Math.exp(-FOLLOW.outEase * dt)),
            (FOLLOW.out * dt) / FOLLOW.back,
          );
    const far = back * this.reach;
    at.set(ox + dx * far, y + dy * far, oz + dz * far);
    at.y = Math.max(at.y, lowest());
    const since = Math.min(this.doing.landed, this.wet);
    if (since >= 0 && since < 0.6) {
      at.y += DIVE.jolt * Math.sin(since * 38) * Math.exp(-since * 8);
    }
    this.tooClose = far < FOLLOW.hide * size;
    camera.rotation.set(
      pitch - (tall ? dress.below * k : 0),
      this.yaw - (tall ? 0 : dress.side * k),
      this.roll,
      "YXZ",
    );
    if (this.driven && this.cockpit) {
      this.lookOut(this.driven, dt);
    } else if (this.floats && this.cockpit && !this.dressing) {
      this.lookOver();
    } else if (this.rides && this.cockpit && !this.dressing) {
      this.lookFromRide(this.rides);
    }
  }

  /** And how much higher it looks than at them, to have all of it in. */
  private lookedUp(dt: number): number {
    const {up, flat, full} = BALLOON.camera;
    const boat = this.sails ?? this.crews;
    if (this.floats) {
      const {above, crumpled} = this.floats;
      const {lerp, smoothstep} = THREE.MathUtils;
      const to = lerp(
        lerp(...(up as [number, number]), smoothstep(above, 0, full)),
        flat,
        crumpled,
      );
      this.higher += (to - this.higher) * (1 - Math.exp(-2.5 * dt));
    } else if (boat ?? this.rides) {
      const to = (boat ?? this.rides)!.camera.up;
      this.higher += (to - this.higher) * (1 - Math.exp(-2.5 * dt));
    }
    return this.higher;
  }

  /** How far out the camera goes to see a balloon, further once it is up, or a
   *  boat; and it comes in again from there when they have got out. */
  private outTo(): number {
    const {near, far, full} = BALLOON.camera;
    const boat = this.sails ?? this.crews;
    if (this.floats) {
      const up = THREE.MathUtils.smoothstep(this.floats.above, 0, full);
      this.outs = THREE.MathUtils.lerp(near, far, up);
    } else if (boat ?? this.rides) {
      this.outs = (boat ?? this.rides)!.camera.out;
    }
    return this.outs;
  }

  /** Through their own eyes on a ride, going over with it. */
  private lookFromRide(what: Ride): void {
    const {camera} = this;
    const {fov, high, out, leans} = FAIR.eyes;
    const {seat, stands} = what;
    const {turned} = seat.hung;
    const yaw = seat.yaw;
    camera.position
      .set(
        -Math.sin(yaw) * out,
        stands ? FLY.eyeHeight : high,
        -Math.cos(yaw) * out,
      )
      .applyQuaternion(turned)
      .add(seat.hung.from);
    camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
    this.tipped.identity().slerp(turned, leans);
    camera.quaternion.premultiply(this.tipped);
    camera.fov = fov;
    this.tooClose = true;
  }

  /** Through their own eyes up in a balloon, leaning out to see down. */
  private lookOver(): void {
    const {camera, position} = this;
    const {fov, out, leans} = BALLOON.eyes;
    const off = out + leans * Math.max(0, -Math.sin(this.pitch));
    camera.position.set(
      position.x - Math.sin(this.yaw) * off,
      position.y,
      position.z - Math.cos(this.yaw) * off,
    );
    camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
    camera.fov = fov;
    // They are not drawn, or it would be the inside of their head.
    this.tooClose = true;
  }

  /** Through the driver's own eyes, wherever a drag has turned their head. */
  private lookOut(what: Driven, dt: number): void {
    const {camera} = this;
    const {seat, eyes, bike} = what.spec;
    if (!eyes && !bike) {
      return;
    }
    const K = bike ? BIKES.eyes : RALLY.cockpit;
    const dragged = this.fingers.size > 0;
    if (!dragged) {
      // Straight ahead again as soon as it is let go of.
      this.yaw = what.yaw + angle(this.yaw - what.yaw) * Math.exp(-7 * dt);
    }
    const aside = angle(this.yaw - what.yaw);
    const level = what.spec.camera.pitch;
    const nod = dragged ? this.pitch - level : 0;
    this.glance += (nod - this.glance) * (1 - Math.exp(-10 * dt));
    if (eyes) {
      camera.position
        .set(seat.side, eyes.high, eyes.back)
        .applyQuaternion(what.frame)
        .add(what.at);
    }
    // On a bicycle they lean about too much for that. Whoever has them pedal
    // puts the camera at their eyes, once it is known where those are.
    peek.set(
      K.pitch + THREE.MathUtils.clamp(this.glance, -0.5, 0.4),
      THREE.MathUtils.clamp(aside, -K.turns, K.turns),
      0,
      "YXZ",
    );
    lies.setFromQuaternion(what.frame, "YXZ");
    if (bike) {
      lies.z *= BIKES.eyes.leans;
    }
    camera.quaternion.setFromEuler(peek).premultiply(laid.setFromEuler(lies));
    camera.fov = K.fov;
    this.tooClose = false;
  }

  private speed(): number {
    const {x, y, z} = this.position;
    // Never less than nothing, or down in a hole they could not climb out.
    const above = Math.max(0, y - Math.max(0, this.groundAt(x, z)));
    return Math.min(FLY.maxSpeed, FLY.speed + above * FLY.speedPerMetre);
  }

  private forward(out: THREE.Vector3): THREE.Vector3 {
    return out
      .set(
        -Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        -Math.cos(this.yaw) * Math.cos(this.pitch),
      )
      .normalize();
  }

  /** How much of its speed a flight still has, if it has been told to stop. */
  private stepHalt(dt: number): number {
    const {halting, instead, doing} = this;
    let left = 1;
    this.pull = 0;
    if (halting !== null) {
      const low = this.skimming !== null;
      const flying = low || this.swoop !== null;
      const over =
        halting >= HALT.seconds + (instead === null ? 0 : HALT.settle);
      if (!flying || over) {
        // Nowhere now but where they are, or off to the other place.
        this.halting = this.instead = null;
        if (flying) {
          this.swoop = null;
          this.stopErrand();
          this.velocity.set(0, 0, 0);
        }
        if (instead) {
          if (low || this.standing) {
            this.runTo(instead);
          } else {
            this.flyTo(instead);
          }
        }
      } else {
        const {velocity} = doing;
        const fast = Math.sqrt(
          velocity.x * velocity.x + velocity.z * velocity.z,
        );
        const part = Math.max(0, 1 - halting / HALT.seconds);
        left = part * part;
        this.halting = halting + dt;
        this.pull = Math.min(1, fast / Math.max(left, 0.05) / HALT.full) * part;
      }
    }
    this.legsGo +=
      (HALT.swing * HALT.swing * (this.pull - doing.brake) -
        2 * HALT.held * HALT.swing * this.legsGo) *
      dt;
    doing.brake += this.legsGo * dt;
    return left;
  }

  private onDown = (e: PointerEvent): void => {
    if (this.dressing) {
      if (this.fingers.size === 0) {
        this.fingers.set(e.pointerId, {x: e.clientX, y: e.clientY});
      }
      return;
    }
    if (this.swoop || this.skimming) {
      // A press during a flight means stop. Two of them mean stop, and then go
      // there instead.
      this.halting ??= 0;
    }
    const sticks = this.stick.inZone(e.clientX, e.clientY);
    // A mouse has no thumb on the stick: it can double-click anywhere.
    if (!sticks || e.pointerType === "mouse") {
      this.pressed = {id: e.pointerId, x: e.clientX, y: e.clientY};
    }
    if (sticks || this.fingers.size >= 2) {
      return;
    }
    this.fingers.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (this.fingers.size === 2) {
      // Neither of them is a tap now.
      this.pressed = this.lastTap = null;
      const [a, b] = [...this.fingers.values()];
      this.pinch = this.startPinch((a.x + b.x) / 2, (a.y + b.y) / 2);
      if (this.pinch && !this.swoop && !this.skimming) {
        this.stopErrand();
      }
    }
  };

  private apart(): number {
    const [a, b] = [...this.fingers.values()];
    return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y));
  }

  /** There is nobody to be seen, and nothing that they are on or in: only a
   *  pair of eyes, which can go anywhere. */
  private get roams(): boolean {
    return (
      this.bare && !this.riding && !this.driven && !this.aboard && !this.hold
    );
  }

  /** Takes hold of what is at a spot on the glass, if it is that and not the
   *  camera that a pinch is to move. */
  private startPinch(
    x: number,
    y: number,
  ): {ray: THREE.Vector3; far: number} | null {
    if (!this.roams) {
      return null;
    }
    const ray = this.rayAt(x, y);
    const far = this.groundAlong(ray) ?? FLY.pinchFurthest;
    return {
      ray,
      far: THREE.MathUtils.clamp(far, FLY.pinchNearest, FLY.pinchFurthest),
    };
  }

  /** Brings the camera nearer until they look `by` times as big. They stay
   *  where they are: it was them that a pinch moved once, and closing two
   *  fingers put them on the far side of the harbour. With nobody there that
   *  is just what is wanted, and quickly: it goes towards what is pinched
   *  until that looks so many times as big. */
  private zoom(by: number): void {
    if (this.pinch) {
      const {ray, far} = this.pinch;
      const next = Math.max(FLY.pinchNearest, far / by);
      this.position.addScaledVector(ray, far - next);
      this.pinch.far = next;
      return;
    }
    const [near, far] = FLY.zoom;
    this.zoomed = THREE.MathUtils.clamp(this.zoomed / by, near, far);
  }

  private onMove = (e: PointerEvent): void => {
    const finger = this.fingers.get(e.pointerId);
    if (!finger) {
      return;
    }
    if (this.dressing) {
      this.spin += (e.clientX - finger.x) * FLY.look * 2;
      finger.x = e.clientX;
      return;
    }
    if (this.fingers.size === 2) {
      const before = this.apart();
      finger.x = e.clientX;
      finger.y = e.clientY;
      this.zoom(this.apart() / before);
      return;
    }
    if (e.pointerType === "mouse" && e.shiftKey) {
      this.pan(finger, e);
      finger.x = e.clientX;
      finger.y = e.clientY;
      return;
    }
    this.grabbed = null;
    // The town goes with a finger, as a photograph would, both ways. With a
    // mouse only sideways: up and down the view does, so drag up to look up.
    const down = e.pointerType === "mouse" ? -1 : 1;
    this.yaw += (e.clientX - finger.x) * FLY.look;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch + down * (e.clientY - finger.y) * FLY.look,
      ...FLY.nod,
    );
    finger.x = e.clientX;
    finger.y = e.clientY;
  };

  /** Slide over the ground, never up or down, so that what the mouse took
   *  hold of stays under it. Shift may go down or up in the middle of a drag:
   *  each time it goes down is a new hold. */
  private pan(
    from: {x: number; y: number},
    to: {clientX: number; clientY: number},
  ): void {
    this.grabbed ??= THREE.MathUtils.clamp(
      this.groundAlong(this.rayAt(from.x, from.y)) ?? FLY.panFurthest,
      FLY.panNearest,
      FLY.panFurthest,
    );
    const tall = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const metres = (this.grabbed * tall) / this.surface.clientHeight;
    // Ground seen at a slant is squashed: a pixel up the screen is more of it
    // than a pixel across. Seen edge on it would be no end of it.
    const slant = Math.max(FLY.panSlant, Math.abs(Math.sin(this.pitch)));
    const side = -(to.clientX - from.x) * metres;
    const ahead = ((to.clientY - from.y) * metres) / slant;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    this.position.x += cos * side - sin * ahead;
    this.position.z += -sin * side - cos * ahead;
  }

  private onUp = (e: PointerEvent): void => {
    this.grabbed = null;
    // Whichever is left goes back to turning the head.
    this.fingers.delete(e.pointerId);
    this.pinch = null;
    const tap = this.pressed;
    this.pressed = null;
    if (
      !tap ||
      tap.id !== e.pointerId ||
      Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10
    ) {
      return;
    }
    const last = this.lastTap;
    if (
      last &&
      e.timeStamp - last.t < FLY.doubleTapMs &&
      Math.hypot(e.clientX - last.x, e.clientY - last.y) < FLY.doubleTapPixels
    ) {
      this.lastTap = null;
      this.goToScreen(e.clientX, e.clientY);
    } else {
      const eye = this.camera.position;
      const ray = this.rayAt(e.clientX, e.clientY);
      if (
        this.halting === null &&
        !this.dressing &&
        this.onTap(eye, ray, () => this.groundAlong(ray) ?? Infinity)
      ) {
        this.lastTap = null;
        this.stopErrand();
        return;
      }
      const what =
        this.halting === null && this.onRead ? plaques.hit(eye, ray) : null;
      if (what) {
        this.lastTap = null;
        this.stopErrand();
        this.onRead?.(what);
        return;
      }
      this.lastTap = {x: e.clientX, y: e.clientY, t: e.timeStamp};
      // Running somewhere, a drag looks round and only a tap says stop. Two
      // send them somewhere else.
      if (this.halting === null) {
        this.stopErrand();
      }
    }
  };

  /** The way out from the eye through a spot on the glass. */
  private rayAt(clientX: number, clientY: number): THREE.Vector3 {
    // Not the window's own size, which an iPhone can give as less than is drawn.
    const {clientWidth, clientHeight} = this.surface;
    return new THREE.Vector3(
      (clientX / clientWidth) * 2 - 1,
      1 - (clientY / clientHeight) * 2,
      0.5,
    )
      .unproject(this.camera)
      .sub(this.camera.position)
      .normalize();
  }

  /** The top of whatever is at a spot: a roof, the ground or the sea. */
  private surfaceAt(x: number, z: number): number {
    return Math.max(
      0,
      this.groundAt(x, z),
      this.footing.deck(x, z, Infinity),
      this.solids.topNear(x, z, 0.01),
    );
  }

  /** How far off the ground or a roof is that way, or null for the sky. */
  private groundAlong(ray: THREE.Vector3): number | null {
    // Walk out along the line of sight to where it goes into the ground,
    // or the sea. Longer steps further out, where a miss matters less.
    const eye = this.camera.position;
    const at = eye.clone();
    const hit = (far: number): boolean => {
      at.copy(eye).addScaledVector(ray, far);
      return at.y <= this.surfaceAt(at.x, at.z);
    };
    let clear = 0;
    for (let far = 2; far < 9000; far += Math.max(1.5, far * 0.02)) {
      if (hit(far)) {
        // Somewhere in the last step: to within a hand of where.
        let past = far;
        while (past - clear > 0.1) {
          const half = (past + clear) / 2;
          if (hit(half)) {
            past = half;
          } else {
            clear = half;
          }
        }
        return past;
      }
      clear = far;
    }
    return null;
  }

  /** Go to whatever ground is under a spot on the glass: running, if they are
   *  on their feet, and flying if they are flying. */
  private goToScreen(clientX: number, clientY: number): void {
    if (this.driven || this.paces || this.sails || this.crews || this.rides) {
      return;
    }
    const ray = this.rayAt(clientX, clientY);
    const far = this.groundAlong(ray);
    const eye = this.camera.position;
    const at = eye.clone().addScaledVector(ray, far ?? BARRIER.sky);
    if (this.beyond(at, eye, ray) || far === null) {
      return;
    }
    if (this.floats) {
      this.floats.goal = {x: at.x, z: at.z};
      return;
    }
    if (this.halting !== null) {
      this.instead = at;
    } else if (this.leapt || !this.leapTo(at)) {
      this.goOn(at);
    }
  }

  private goOn(at: THREE.Vector3): void {
    if (this.standing) {
      this.runTo(at);
    } else {
      this.flyTo(at);
    }
  }

  /** If a place is over the edge of the map, shows them the edge and takes them
   *  up to it on their way there. False if it is not. */
  private beyond(
    at: THREE.Vector3,
    eye: THREE.Vector3,
    ray: THREE.Vector3,
  ): boolean {
    const {bounds, position} = this;
    if (
      at.x > bounds.x0 &&
      at.x < bounds.x1 &&
      at.z > bounds.z0 &&
      at.z < bounds.z1
    ) {
      return false;
    }
    // It shows where their finger was.
    const seen = toEdge(bounds, eye.x, eye.z, ray.x, ray.z);
    this.onEdge(eye.clone().addScaledVector(ray, seen));
    const way = at.clone().sub(position);
    // A little more than they are held off by, or they would never be there.
    const inner = this.within(BARRIER.short * this.size() + 0.5);
    const share = toEdge(inner, position.x, position.z, way.x, way.z);
    const stop = position.clone().addScaledVector(way, share);
    const flat = Math.hypot(stop.x - position.x, stop.z - position.z);
    if (flat < 1) {
      this.stopErrand();
      this.swoop = null;
      this.doing.yaw = Math.atan2(-way.x, -way.z);
    } else if (this.standing) {
      stop.y = this.surfaceAt(stop.x, stop.z);
      this.runTo(stop);
    } else {
      this.flyTo(at, stop);
    }
    return true;
  }

  /** Where a double tap is taking them, until they are there: or null. */
  goal(): THREE.Vector3 | null {
    const {bounds, swoop} = this;
    let at =
      this.halting !== null
        ? this.instead
        : (this.errand?.to ?? this.skimming?.to ?? null);
    // Coming in from the sky at the beginning is nobody's doing.
    // And a scroll says for itself where it is.
    if (
      !at &&
      this.halting === null &&
      swoop &&
      !swoop.falling &&
      !swoop.then
    ) {
      const {target, to} = swoop;
      at = target;
      if (
        target.x < bounds.x0 ||
        target.x > bounds.x1 ||
        target.z < bounds.z0 ||
        target.z > bounds.z1
      ) {
        at = to.clone().setY(this.surfaceAt(to.x, to.z));
      }
    }
    // Sliding to a stop on it is not there yet.
    this.bound = at ?? (this.slide ? this.bound : null);
    return this.bound;
  }

  private stopErrand(): void {
    this.bound = null;
    this.errand = null;
    this.skimming = null;
  }

  /** Where somebody could stand, or null: for the way to be felt out with. */
  private readonly walk = (x: number, z: number, from: number): Spot | null =>
    this.roomAt(x, z, from, false);

  /** The same with the water as good as the land. */
  private readonly wade = (x: number, z: number, from: number): Spot | null =>
    this.roomAt(x, z, from, true);
  private readonly wash = (x: number, z: number, y: number): number =>
    afloat({x, y, z}) ? SWIMS.rough : this.rough(x, z, y);

  private roomAt(
    x: number,
    z: number,
    from: number,
    swims: boolean,
  ): Spot | null {
    const {x0, z0, x1, z1} = this.bounds;
    const edge = BARRIER.short;
    if (
      x < x0 + edge ||
      x > x1 - edge ||
      z < z0 + edge ||
      z > z1 - edge ||
      stems.near(x, z, ERRAND.stem)
    ) {
      return null;
    }
    const eyes = from + FLY.eyeHeight;
    const y = this.under(x, z, eyes);
    if (!swims && y < -0.3) {
      return null;
    }
    const {probe, solids} = this;
    probe.set(x, y + FLY.eyeHeight, z);
    // Up on a high wall or a pier they are kept further off things.
    const clear = Math.max(ERRAND.clear, this.radius(probe) + 0.02);
    if (bars.keep(probe, probe, y) && solids.free(probe, clear)) {
      return {x: probe.x, y: this.under(probe.x, probe.z, eyes), z: probe.z};
    }
    probe.set(x, y + FLY.eyeHeight, z);
    if (solids.free(probe, clear)) {
      return {x, y, z};
    }
    // Over a little from the wall, if there is room there.
    if (
      !solids.clear(probe, clear, this.nudge) ||
      Math.abs(probe.y - y - FLY.eyeHeight) > 0.01 ||
      Math.hypot(probe.x - x, probe.z - z) > ERRAND.aside
    ) {
      return null;
    }
    const over = this.under(probe.x, probe.z, eyes);
    return (!swims && over < -0.3) || stems.near(probe.x, probe.z, ERRAND.stem)
      ? null
      : {x: probe.x, y: over, z: probe.z};
  }
  private readonly nudge = {x: 0, z: 0, solid: null};
  private readonly probe = new THREE.Vector3();
  private readonly open = (a: Spot, b: Spot): number => {
    // Not quite halfway. Two that were moved over from the same wall have it
    // exactly halfway, and right on the line of one is not touching it.
    const k = 0.42;
    this.probe.set(
      a.x + (b.x - a.x) * k,
      a.y + (b.y - a.y) * k + FLY.eyeHeight,
      a.z + (b.z - a.z) * k,
    );
    if (
      !this.solids.free(this.probe, ERRAND.between) ||
      stems.near(this.probe.x, this.probe.z, ERRAND.stem / 2)
    ) {
      return Infinity;
    }
    if (afloat(a) !== afloat(b)) {
      // Out of the water on to something they come at it from low down: up a
      // slip or a quay they can, and the side of a boat stops them.
      const dry = afloat(a) ? b : a;
      this.probe.set(dry.x, Math.min(a.y, b.y) + FLY.eyeHeight, dry.z);
      if (!this.solids.free(this.probe, ERRAND.between)) {
        return Infinity;
      }
    }
    const over = Math.max(a.y, b.y) + HOP.least;
    return lowWalls.crossed(a.x, a.z, b.x, b.z, over, this.found)
      ? this.found.bar
        ? HOP.barToll
        : HOP.toll
      : 0;
  };
  private readonly rough = (x: number, z: number, y: number): number =>
    (this.footing.underfoot(x, z, y) === "grass" ? ERRAND.grass : 1) *
    (bushes.near(x, z, 0) ? ERRAND.bush : 1);

  /** The nearest place to get out of the water, with nothing in the way. */
  private ashore(from: Spot): Spot | null {
    const {probe} = this;
    for (let r = 2; r < 500; r += r < 40 ? 2 : 6) {
      const ways = Math.min(64, 8 + r);
      for (let k = 0; k < ways; k++) {
        const a = (k / ways) * Math.PI * 2;
        const x = from.x + Math.cos(a) * r;
        const z = from.z + Math.sin(a) * r;
        const spot = this.walk(x, z, this.footing.ground(x, z));
        if (!spot || spot.y < 0 || spot.y > 2) {
          continue;
        }
        let clear = true;
        for (let far = 1.5; far < r && clear; far += 1.5) {
          const k = far / r;
          probe.set(
            from.x + (spot.x - from.x) * k,
            1,
            from.z + (spot.z - from.z) * k,
          );
          clear = this.solids.free(probe, 0.6);
        }
        if (clear) {
          return spot;
        }
      }
    }
    return null;
  }

  /** Looks for a way by land from one place to somewhere near another, a bit
   *  at a time: for whatever else runs about. */
  *wayTo(
    from: Spot,
    x: number,
    z: number,
  ): Generator<void, Array<Spot> | null> {
    if (from.y < -0.3) {
      const shore = this.ashore(from);
      return shore && [from, shore];
    }
    const to = this.walk(x, z, this.footing.ground(x, z));
    if (!to) {
      return null;
    }
    return yield* findRoute(from, to, this.walk, this.rough, this.open);
  }

  /** Sprint to a place, by land; or if there is no way there by land, go low
   *  over whatever is between. */
  runTo(target: THREE.Vector3): void {
    this.swoop = null;
    this.stopErrand();
    if (this.dressing || this.hold) {
      return;
    }
    const {position} = this;
    const roof = this.solids.topNear(target.x, target.z, 0.01);
    const to = target.clone();
    // A tap on a wall is for the foot of it, on the side it was seen from.
    // One on a roof is for the roof.
    const wall = roof > target.y + 1;
    // A bridge is solid under its road, and that is no roof: they are over it.
    const floor = Math.max(
      this.groundAt(target.x, target.z),
      this.footing.deck(target.x, target.z, target.y + 1),
    );
    // Whoever cannot fly there goes from wherever they are, in the water or
    // halfway over a fence, and a tap on the water is somewhere to swim to.
    const swims = this.riding || this.gravity;
    const wet = swims && floor < -0.3;
    if (wall || wet || roof < floor) {
      const end = wet ? this.wade(target.x, target.z, 0) : this.footOf(target);
      if (end) {
        to.set(end.x, end.y, end.z);
        if (this.doing.way === "foot" || swims) {
          const feet = swims
            ? this.under(position.x, position.z, position.y)
            : position.y - FLY.eyeHeight;
          this.errand = {
            to,
            search: this.longWay({x: position.x, y: feet, z: position.z}, end),
            way: [],
            waited: 0,
            next: 1,
            best: Infinity,
            idle: 0,
            slips: false,
            again: 0,
          };
          return;
        }
      }
    }
    this.skimTo(to);
  }

  /** The nearest place to one that somebody could stand, or null. */
  private footOf(target: THREE.Vector3): Spot | null {
    const eye = this.camera.position;
    const from = Math.max(
      this.groundAt(target.x, target.z),
      Math.min(target.y, this.footing.deck(target.x, target.z, target.y + 1)),
    );
    let best: Spot | null = null;
    let least = Infinity;
    for (let r = 0; r <= ERRAND.near && !best; r += 0.5) {
      for (let k = 0; k < Math.max(1, r * 12); k++) {
        const a = (k / Math.max(1, r * 12)) * Math.PI * 2;
        const x = target.x + Math.cos(a) * r;
        const z = target.z + Math.sin(a) * r;
        const spot = this.walk(x, z, from);
        const away = Math.hypot(x - eye.x, z - eye.z);
        if (spot && away < least) {
          least = away;
          best = spot;
        }
      }
    }
    return best;
  }

  private longWay(
    from: Spot,
    to: Spot,
  ): Generator<Array<Spot> | undefined, boolean> {
    return longRoute(
      from,
      to,
      this.roads,
      this.walk,
      this.rough,
      this.open,
      this.riding || this.gravity
        ? {
            swim: this.riding ? SWIMS.horse : SWIMS.foot,
            walk: this.wade,
            rough: this.wash,
          }
        : null,
    );
  }

  /** Spends a little of this frame looking for the way, if there is not much
   *  of it known in front of them. Whether there is any to be going on with. */
  private look(errand: Errand, dt: number): boolean {
    const {way, next} = errand;
    let known = 0;
    let {x, z} = this.position;
    for (let k = next; k < way.length; k++) {
      known += Math.hypot(way[k].x - x, way[k].z - z);
      ({x, z} = way[k]);
    }
    const idle = known < ERRAND.turned;
    errand.waited = idle ? errand.waited + dt : 0;
    const until =
      performance.now() +
      (errand.waited > 0.25 ? ERRAND.sliceLong : ERRAND.slice);
    while (errand.search && known < ROAD_GRAPH.ahead) {
      const step = errand.search.next();
      if (step.done) {
        errand.search = null;
        if (!step.value) {
          this.skimTo(errand.to);
          return false;
        }
      } else if (step.value) {
        const more = step.value;
        for (let k = 1; k < more.length; k++) {
          known += Math.hypot(
            more[k].x - more[k - 1].x,
            more[k].z - more[k - 1].z,
          );
        }
        // Each begins where the last one ended.
        errand.way.push(...(errand.way.length ? more.slice(1) : more));
      }
      if (performance.now() >= until) {
        break;
      }
    }
    if (errand.search && errand.waited > ERRAND.patience) {
      this.skimTo(errand.to);
      return false;
    }
    return errand.way.length > errand.next;
  }

  /** Which way to run now and how hard, or null if they are not. */
  private stepErrand(dt: number): THREE.Vector2 | null {
    const {errand, position} = this;
    if (!errand) {
      return null;
    }
    if (errand.search && !this.look(errand, dt)) {
      return null;
    }
    const {way} = errand;
    let goal = way[errand.next];
    let far = Math.hypot(goal.x - position.x, goal.z - position.z);
    const last = errand.next === way.length - 1 && !errand.search;
    if (far < (last ? 0.4 : ERRAND.turned)) {
      if (last) {
        this.errand = null;
        return null;
      }
      if (errand.next === way.length - 1) {
        // The rest of it is not known yet.
        return null;
      }
      goal = way[++errand.next];
      far = Math.hypot(goal.x - position.x, goal.z - position.z);
      errand.best = Infinity;
      errand.slips = false;
    }
    errand.idle = far < errand.best - 0.2 ? 0 : errand.idle + dt;
    errand.best = Math.min(errand.best, far + 0.2 * Math.sign(errand.idle));
    if (last && far < ERRAND.close && errand.idle > 0.3) {
      // Up against the wall of it, which is as near as they can get.
      this.errand = null;
      return null;
    }
    if (errand.idle > ERRAND.stuck) {
      this.skimTo(errand.to);
      return null;
    }
    const x = (goal.x - position.x) / far;
    const z = (goal.z - position.z) / far;
    if (errand.idle > ERRAND.snagged && !errand.slips) {
      if (errand.again < ERRAND.looks) {
        // Going fast they can swing wide, round the wrong side of something.
        errand.again++;
        errand.waited = errand.idle = 0;
        errand.best = Infinity;
        errand.next = 1;
        errand.way = [];
        errand.search = this.longWay(
          {x: position.x, y: position.y - FLY.eyeHeight, z: position.z},
          errand.to,
        );
        return null;
      }
      errand.slips = true;
    }
    if (errand.slips) {
      // There is room for them all along the way: it was felt out. So it is
      // only the corner of something, and they can be moved along past it.
      const by = Math.min(far, ERRAND.slip * dt);
      this.was.x += x * by;
      this.was.z += z * by;
      position.copy(this.was);
    }
    // Into a corner more slowly, the sharper it is; and gently to a stop.
    let slow = 0;
    const then = way[errand.next + 1];
    if (then) {
      const long = Math.hypot(then.x - goal.x, then.z - goal.z) || 1;
      const same = ((then.x - goal.x) * x + (then.z - goal.z) * z) / long;
      slow = THREE.MathUtils.clamp(1 - same, 0, 1);
    } else if (last) {
      slow = 1.4;
    }
    const pace = Math.hypot(this.velocity.x, this.velocity.z);
    const skids = pace > SKID.from && !this.riding;
    // Nobody can dig their heels in while they are in the air: off a kerb, or
    // over a wall. They do it as soon as they are down.
    const down = this.grounded && this.doing.way === "foot";
    if (last && skids && down && far < pace ** 2 / (2 * SKID.brake)) {
      // So as to come to a stop just there.
      this.dig(x, z, pace, pace ** 2 / (2 * Math.max(1, far)));
      this.errand = null;
      return null;
    }
    // The quicker they are, the sooner they have to begin.
    const from = ERRAND.slowFrom * Math.max(1, pace / PERSON.sprint);
    if (last && skids) {
      slow = 0;
    }
    const near = 1 - Math.min(1, far / from);
    const hard = Math.max(0.15, 1 - (1 - ERRAND.slowTo) * slow * near);
    if (this.fingers.size === 0) {
      const off = angle(Math.atan2(-x, -z) - this.yaw);
      this.yaw += off * (1 - Math.exp(-ERRAND.look * dt));
    }
    return this.course.set(x * hard, z * hard);
  }
  private readonly course = new THREE.Vector2();

  /** Off to a place in a straight line, as low as can be. */
  private skimTo(target: THREE.Vector3): void {
    this.errand = null;
    if (this.flies) {
      this.flyTo(target);
      return;
    }
    if (this.riding || this.gravity) {
      // Not on a horse, nor for anyone if they cannot fly.
      this.stopErrand();
      return;
    }
    const S = ERRAND.skim;
    const from = this.position.clone();
    const long = Math.hypot(target.x - from.x, target.z - from.z);
    const parts = Math.round(THREE.MathUtils.clamp(long / S.every, 4, S.parts));
    const every = long / parts;
    const least = new Float32Array(parts + 1);
    // Room to slide is looked for first; the way down to it has to be clear
    // as well, and that is only known once the whole way has been felt out.
    const ways = [...this.landfalls(from, target, long), null];
    for (const land of ways) {
      const high = this.skimHeights(from, target, long, parts, least, land);
      if (land) {
        const k = Math.min(parts, Math.ceil(land.at / every));
        const over = high[k] - land.floor - FLY.eyeHeight;
        if (over > S.landing.over) {
          continue;
        }
      }
      this.skimming = {
        from,
        to: target.clone(),
        long,
        high,
        gone: 0,
        speed: 0,
        most: Math.max(SKIM.speed, long / S.seconds),
        land,
      };
      return;
    }
  }

  /** The ways there are to slide to a stop on a place, the fastest first: it
   *  has to be level enough, and with nothing in the way. */
  private landfalls(
    from: THREE.Vector3,
    to: THREE.Vector3,
    long: number,
  ): Array<Landfall> {
    const L = ERRAND.skim.landing;
    const dx = (to.x - from.x) / Math.max(long, 0.01);
    const dz = (to.z - from.z) / Math.max(long, 0.01);
    const {probe} = this;
    const found: Array<Landfall> = [];
    let x = to.x;
    let z = to.z;
    let y = this.under(x, z, to.y + FLY.eyeHeight + 0.5);
    let back = 0;
    const free = (): boolean =>
      y > PERSON.floats + 0.12 &&
      this.solids.free(probe.set(x, y + FLY.eyeHeight, z), BUMP.closest) &&
      !stems.near(x, z, 0.2);
    if (!free()) {
      return found;
    }
    for (const [fast, room] of [...L.ways].reverse()) {
      if (room + L.gather > long) {
        break;
      }
      while (back < room) {
        const by = Math.min(L.step, room - back);
        const [px, pz, py] = [x, z, y];
        back += by;
        x -= dx * by;
        z -= dz * by;
        y = this.under(x, z, py + FLY.eyeHeight);
        const wall = Math.max(y, py) + HOP.least;
        if (
          Math.abs(y - py) > L.steepest * by ||
          !free() ||
          lowWalls.crossed(px, pz, x, z, wall, this.found)
        ) {
          return found;
        }
      }
      found.unshift({at: long - room, floor: y, fast});
    }
    return found;
  }

  /** How high to be at each part of a low flight. */
  private skimHeights(
    from: THREE.Vector3,
    target: THREE.Vector3,
    long: number,
    parts: number,
    least: Float32Array,
    land: Landfall | null,
  ): Float32Array {
    const S = ERRAND.skim;
    const every = long / parts;
    let [px, pz] = [from.x, from.z];
    for (let k = 0; k <= parts; k++) {
      const x = from.x + ((target.x - from.x) * k) / parts;
      const z = from.z + ((target.z - from.z) * k) / parts;
      const ground = Math.max(
        this.footing.ground(x, z),
        this.footing.deck(x, z, Infinity),
      );
      least[k] = Math.max(
        SKIM.low,
        ground < 0.05 ? 0 : ground + S.land,
        this.solids.topNear(x, z, 1.5 + every / 2) + S.roof,
      );
      const left = land ? land.at - every * k : Infinity;
      if (land && left <= 0) {
        least[k] = land.floor + FLY.eyeHeight;
      } else if (left < S.landing.glide) {
        // Lower and lower, but never through a roof.
        const roof = this.solids.topNear(x, z, 1.5) + S.roof;
        const feet = 0.1 + ((S.land - FLY.eyeHeight) * left) / S.landing.glide;
        least[k] = Math.max(roof, ground + FLY.eyeHeight + feet);
      }
      // Over the garden walls, and not through them.
      const wall = Math.max(ground, 0) + HOP.least;
      if (k && lowWalls.crossed(px, pz, x, z, wall, this.found)) {
        const top = this.found.top + HOP.clear + FLY.eyeHeight;
        least[k] = Math.max(least[k], top);
        least[k - 1] = Math.max(least[k - 1], top);
      }
      [px, pz] = [x, z];
    }
    // Up in good time for a roof, and down again after it.
    const high = least.slice();
    for (let k = 1; k <= parts; k++) {
      high[k] = Math.max(high[k], high[k - 1] - S.slope * every);
    }
    for (let k = parts - 1; k >= 0; k--) {
      high[k] = Math.max(high[k], high[k + 1] - S.slope * every);
    }
    return high;
  }

  /** One step of a low flight. False if there is none. */
  private stepSkim(dt: number, slow: number): boolean {
    const s = this.skimming;
    if (!s) {
      return false;
    }
    const S = ERRAND.skim;
    const {position, velocity} = this;
    const parts = s.high.length - 1;
    const {land} = s;
    const high = (gone: number): number => {
      const at = Math.min(parts, (gone / Math.max(s.long, 0.01)) * parts);
      const k = Math.min(parts - 1, Math.floor(at));
      const way = s.high[k] + (s.high[k + 1] - s.high[k]) * (at - k);
      if (!land) {
        return way;
      }
      const near = 1 - (land.at - gone) / S.landing.flare;
      const eyes = land.floor + FLY.eyeHeight;
      return way + (eyes - way) * THREE.MathUtils.smoothstep(near, 0, 1);
    };
    const left = s.long - s.gone;
    const arrived = left < 0.05;
    const x = (s.to.x - s.from.x) / Math.max(s.long, 0.01);
    const z = (s.to.z - s.from.z) / Math.max(s.long, 0.01);
    let want = high(s.gone);
    if (arrived) {
      // Down on to their feet, unless there is only water to stand on.
      const under = this.under(position.x, position.z, position.y);
      want = under <= PERSON.floats + 0.12 ? SKIM.low : under + FLY.eyeHeight;
    }
    // Beside a house they go straight up first, and on from over the eaves.
    const short = Math.max(0, want - position.y);
    const free = 1 - THREE.MathUtils.smoothstep(short, 0.3, 2);
    const gather = s.most / S.gather;
    // Slowing down for the place; or only to the speed they are to land at.
    const until = land ? land.at - s.gone : left;
    const end = land ? land.fast : 0.3;
    s.speed = Math.min(
      s.speed + gather * dt,
      s.most,
      Math.sqrt(2 * gather * Math.max(0, until) + end * end),
    );
    const go = Math.min(left, s.speed * free * slow * dt);
    s.speed = Math.min(s.speed, s.most * free + 1);
    s.gone += go;
    // Fast enough to keep up with the slope it is climbing.
    const rise = Math.max(S.rise, s.speed * S.slope * 1.2) * dt;
    const fall = arrived ? S.settle * dt : rise;
    const next = arrived ? want : high(s.gone);
    const up = THREE.MathUtils.clamp(next - position.y, -fall, rise);
    position.set(s.from.x + x * s.gone, position.y + up, s.from.z + z * s.gone);
    velocity.set((x * go) / dt, 0, (z * go) / dt);
    if (land && s.gone >= land.at) {
      // Feet first, and heels in.
      const on = this.under(position.x, position.z, position.y);
      if (position.y - on - FLY.eyeHeight < S.landing.over) {
        position.y = on + FLY.eyeHeight;
        const fast = Math.max(1, s.speed * slow);
        const room = Math.max(0.5, s.long - s.gone);
        this.skimming = null;
        this.dig(x, z, fast, fast ** 2 / (2 * room));
        return true;
      }
      s.land = null;
    }
    if (!arrived) {
      const off = angle(Math.atan2(-x, -z) - this.yaw);
      const k = 1 - Math.exp(-ERRAND.look * dt);
      this.yaw += off * k;
      this.pitch += (S.pitch - this.pitch) * k;
    } else if (Math.abs(position.y - want) < 0.02) {
      this.skimming = null;
      velocity.set(0, 0, 0);
      if (want > PERSON.floats + 0.12 + FLY.eyeHeight) {
        // No room to slide, but they still dig their heels in.
        const [fast, room] = S.landing.spot;
        this.dig(x, z, fast, fast ** 2 / (2 * room));
      }
    }
    return true;
  }

  /**
   * Come to where it is now, looking at `target`, out of the sky: from
   * `back` metres behind and `high` up, facing north and down. A hand on the
   * stick or the glass stops it like any other flight.
   */
  comeIn(
    target: THREE.Vector3,
    from: {
      back: number;
      high: number;
      pitch: number;
      swing: number;
      seconds: number;
    },
  ): void {
    const to = this.position.clone();
    const away = to.clone().sub(target).setY(0).normalize();
    this.position.addScaledVector(away, from.back).setY(from.high);
    this.yaw = 0;
    this.pitch = from.pitch;
    this.swoop = {
      from: this.position.clone(),
      to,
      target,
      look: target,
      t: 0,
      seconds: from.seconds,
      rise: 0,
      swing: from.back * from.swing,
      yaw: this.yaw,
      pitch: this.pitch,
      over: new Float32Array(2),
      lifted: 1,
      falling: true,
    };
  }

  /** Swoop to a place: up and round in an arc, and down to right over it; or
   *  as far as `stop`, if that is given, looking at the place from there. */
  flyTo(target: THREE.Vector3, stop?: THREE.Vector3): void {
    // With whatever they are on, if it has wings.
    this.riding = this.flies;
    this.driven = null;
    this.floats = this.sails = this.crews = null;
    this.leaveRide();
    this.stopErrand();
    const from = this.position.clone();
    const dx = (stop ?? target).x - from.x;
    const dz = (stop ?? target).z - from.z;
    const dist = Math.hypot(dx, dz) || 1;
    const over = FLY.eyeHeight + (stop ? 1 : FLY.swoopOver);
    const to = (stop ?? target).clone();
    to.y = Math.max(
      stop ? to.y : 0,
      this.surfaceAt(to.x, to.z) + over,
      this.solids.topNear(to.x, to.z, FLY.swoopRoom) + BUMP.over + 1,
    );
    // Swing out to whichever side the camera is already turned towards. For
    // somewhere right under them, they stay facing as they are.
    const facing = dist > FLY.swoopRoom ? Math.atan2(-dx, -dz) : this.yaw;
    const look = target.clone();
    if (!stop) {
      // Over the place they cannot look at it without looking straight down,
      // so it is at the ground a little way past it.
      const past = (to.y - target.y) / FLY.swoopLookDown;
      look.x -= Math.sin(facing) * past;
      look.z -= Math.cos(facing) * past;
    }
    const turn = Math.atan2(
      Math.sin(facing - this.yaw),
      Math.cos(facing - this.yaw),
    );
    this.swoop = {
      from,
      to,
      target: target.clone(),
      look,
      t: 0,
      seconds: Math.min(
        FLY.swoopLongest,
        FLY.swoopSeconds + (dist / 1000) * FLY.swoopSecondsPerKm,
      ),
      rise: Math.min(FLY.swoopRiseMost, dist * FLY.swoopRise),
      swing: dist * FLY.swoopSwing * (turn < 0 ? 1 : -1),
      yaw: this.yaw,
      pitch: this.pitch,
      over: new Float32Array(0),
      lifted: 0,
      falling: false,
    };
    this.swoop.over = this.clearance(this.swoop);
    if (this.swoop.over[0] < 0.1) {
      this.swoop.lifted = 1;
    }
    this.velocity.set(0, 0, 0);
  }

  /** Off to a place on the map. A horse cannot fly, so it finds its own way and
   *  gallops there. The kart has nobody to drive it but them, and is put there
   *  with them in it, as it is for the names of places; or if there is nowhere
   *  there for it to stand, they go without. */
  flyOver(x: number, z: number): void {
    if (this.dressing || this.hold) {
      return;
    }
    const inner = this.within(BARRIER.short * this.size() + 0.5);
    const at = new THREE.Vector3(
      THREE.MathUtils.clamp(x, inner.x0, inner.x1),
      0,
      THREE.MathUtils.clamp(z, inner.z0, inner.z1),
    );
    at.y = this.surfaceAt(at.x, at.z);
    if (this.floats) {
      this.floats.goal = {x: at.x, z: at.z};
      return;
    }
    if (this.sails?.puts(at.x, at.z)) {
      return;
    }
    if (this.riding && !this.flies) {
      this.runTo(at);
      if (!this.errand) {
        // Nowhere to stand just there: somewhere near it, then.
        const {x: px, z: pz} = this.position;
        const near = this.footNear([px, 0, pz], [at.x, at.y, at.z], true);
        if (near) {
          this.runTo(at.set(near.x, near.y, near.z));
        }
      }
      return;
    }
    if (this.driven) {
      const {x: px, z: pz} = this.position;
      const to = [at.x, at.y, at.z] as const;
      const spot = this.footNear([px, 0, pz], to, true);
      if (spot) {
        this.putAt(spot, Math.atan2(spot.x - at.x, spot.z - at.z));
        return;
      }
    }
    this.flyTo(at);
  }

  /** Swoop to something and come down on their feet beside it, `off` metres
   *  from the middle of it: on whichever side is nearest and has room. They
   *  can do that even if there is gravity, as it is a long way to walk. */
  flyBeside(what: {at: THREE.Vector3; yaw: number}, off: number): void {
    const {position} = this;
    const {x, y, z} = what.at;
    const facing = Math.atan2(position.x - x, position.z - z);
    // Square on to it, on the side that they come from.
    const side = Math.sin(facing - what.yaw) < 0 ? -1 : 1;
    let spot: Spot | null = null;
    for (const s of [side, -side]) {
      for (const turn of BESIDE.turns) {
        const a = what.yaw + (s * Math.PI) / 2 + turn;
        const found = this.walk(
          x + Math.sin(a) * off,
          z + Math.cos(a) * off,
          y,
        );
        const near = found && Math.hypot(found.x - x, found.z - z);
        // Moved over from a wall it may be in it, or out of reach.
        if (
          found &&
          near &&
          Math.abs(near - off) < 0.35 &&
          Math.abs(found.y - y) < 0.8 &&
          !lowWalls.crossed(x, z, found.x, found.z, y + 0.5, this.found)
        ) {
          spot = found;
          break;
        }
      }
      if (spot) {
        break;
      }
    }
    if (!spot) {
      this.flyTo(what.at);
      return;
    }
    const lands = Math.atan2(spot.x - x, spot.z - z);
    this.comeDown(what.at, spot, lands, lands + BESIDE.aside, BESIDE.down);
  }

  /** The same for a door: straight out in front of it, and facing it. */
  flyToDoor({door, out}: {door: THREE.Vector3; out: THREE.Vector3}): void {
    const {x, y, z} = door;
    const faces = Math.atan2(out.x, out.z);
    for (const off of BESIDE.door) {
      const spot = this.walk(x + out.x * off, z + out.z * off, y);
      if (
        spot &&
        Math.hypot(spot.x - x - out.x * off, spot.z - z - out.z * off) < 0.2 &&
        Math.abs(spot.y - y) < 0.8
      ) {
        this.comeDown(door, spot, faces, faces, BESIDE.doorDown);
        return;
      }
    }
    this.flyTo(door);
  }

  /** Swoop to a spot by something and stand there. They face one way, and the
   *  camera may another, looking this much down. */
  private comeDown(
    what: THREE.Vector3,
    spot: Spot,
    lands: number,
    looks: number,
    down: number,
  ): void {
    const stop = new THREE.Vector3(spot.x, spot.y + FLY.eyeHeight, spot.z);
    this.flyTo(what, stop);
    const s = this.swoop;
    if (!s) {
      return;
    }
    s.lands = lands;
    // All the way down, and not to hover over it.
    s.to.y = stop.y;
    s.over = this.clearance(s);
    const last = s.over.length - 1;
    s.over.forEach((high, k) => {
      s.over[k] = high * (1 - THREE.MathUtils.smoothstep(k / last, 0.75, 1));
    });
    s.look.set(
      spot.x - Math.sin(looks) * 10,
      stop.y - down * 10,
      spot.z - Math.cos(looks) * 10,
    );
  }

  /** In the middle of being flown somewhere. */
  get swooping(): boolean {
    return this.swoop !== null;
  }

  /** Swoop to where a link says, and arrive looking at just what was looked at
   *  from there. False if they cannot just now. */
  flyBack(to: Whereabouts): boolean {
    if (this.dressing || this.hold) {
      return false;
    }
    const {x0, z0, x1, z1} = this.within(BARRIER.short + 0.5);
    let x = THREE.MathUtils.clamp(to.x, x0, x1);
    let z = THREE.MathUtils.clamp(to.z, z0, z1);
    // The same sums as `goBack`, which has the last word.
    const floats = to.flies && to.y !== null && !this.gravity;
    if (!floats && (to.flies || to.y === null)) {
      const ground = this.groundAt(x, z);
      const spot = this.walk(x, z, ground)
        ? null
        : this.footNear([x, 0, z + 1], [x, ground, z]);
      if (spot) {
        ({x, z} = spot);
      }
    }
    const most = to.flies ? -Infinity : (to.y ?? -Infinity) + 0.2;
    const from = Math.max(this.groundAt(x, z) + 1, most);
    const y =
      floats && to.y !== null
        ? Math.max(to.y, this.surfaceAt(x, z) + FLY.eyeHeight)
        : this.under(x, z, from + FLY.eyeHeight) + FLY.eyeHeight;
    const at = new THREE.Vector3(x, y, z);
    this.flyTo(at, at.clone());
    const s = this.swoop;
    if (!s) {
      return false;
    }
    s.then = to;
    s.to.y = y;
    s.over = this.clearance(s);
    const last = s.over.length - 1;
    s.over.forEach((high, k) => {
      s.over[k] = high * (1 - THREE.MathUtils.smoothstep(k / last, 0.75, 1));
    });
    s.lifted = s.over[0] < 0.1 ? 1 : 0;
    const pitch = THREE.MathUtils.clamp(to.pitch ?? -0.1, ...FLY.nod);
    s.look
      .set(
        -Math.sin(to.yaw) * Math.cos(pitch),
        Math.sin(pitch),
        -Math.cos(to.yaw) * Math.cos(pitch),
      )
      .multiplyScalar(30)
      .add(at);
    return true;
  }

  /** Where a flight is after a share of its time, but for the roofs. */
  private along(s: Swoop, t: number, at: THREE.Vector3): void {
    // Slow away, quick through the middle, slow to arrive; or if it comes in
    // falling, quick from the first and only slow to arrive.
    const e = s.falling
      ? 1 - (1 - t) * (1 - t) * (1 - t)
      : t * t * t * (t * (t * 6 - 15) + 10);
    const arc = Math.sin(Math.PI * e);
    const dx = s.to.x - s.from.x;
    const dz = s.to.z - s.from.z;
    const len = Math.hypot(dx, dz) || 1;
    at.set(
      s.from.x + dx * e + (-dz / len) * s.swing * arc,
      // Falling, the height goes first, and it levels out along the water.
      s.to.y +
        (s.from.y - s.to.y) * (s.falling ? Math.pow(1 - e, 1.35) : 1 - e) +
        s.rise * arc,
      s.from.z + dz * e + (dx / len) * s.swing * arc,
    );
  }

  /** How much higher a flight must be than its path, all the way along, to go
   *  over the roofs under it: worked out before it sets off, so that it climbs
   *  in good time and comes down gently. */
  private clearance(s: Swoop): Float32Array {
    const parts = BUMP.parts;
    const need = new Float32Array(parts + 1);
    const at = new THREE.Vector3();
    const last = s.from.clone();
    for (let k = 0; k <= parts; k++) {
      this.along(s, k / parts, at);
      const gone = Math.hypot(at.x - last.x, at.z - last.z);
      last.copy(at);
      const top = this.solids.topNear(at.x, at.z, this.radius(at) + gone);
      if (top > -Infinity) {
        const path = at.y;
        at.y = Math.max(at.y, top);
        need[k] = Math.max(0, top + this.radius(at) + BUMP.over - path);
      }
    }
    // Each roof is a hump with a flat top and long slopes; the highest hump
    // at each part of the way is the one that counts.
    const flat = BUMP.blur * 2 + 1;
    const slope = BUMP.ahead * parts;
    let over = need.map((_, k) => {
      let most = 0;
      for (let j = 0; j <= parts; j++) {
        const u = Math.min(1, Math.max(0, Math.abs(j - k) - flat) / slope);
        most = Math.max(most, need[j] * (0.5 + 0.5 * Math.cos(Math.PI * u)));
      }
      return most;
    });
    for (let twice = 0; twice < 2; twice++) {
      const sharp = over;
      over = sharp.map((_, k) => {
        let sum = 0;
        for (let j = -BUMP.blur; j <= BUMP.blur; j++) {
          sum += sharp[Math.min(parts, Math.max(0, k + j))];
        }
        return sum / (BUMP.blur * 2 + 1);
      });
    }
    return over;
  }

  /** One step of a flight in progress. False once it is over. */
  private stepSwoop(dt: number, slow: number): boolean {
    const s = this.swoop;
    if (!s) {
      return false;
    }
    if (s.lifted < 1) {
      // Beside a house it goes straight up first, and on from over the eaves.
      s.lifted = Math.min(1, s.lifted + dt / BUMP.liftSeconds);
    } else {
      s.t = Math.min(1, s.t + (dt * slow) / s.seconds);
    }
    this.along(s, s.t, this.position);
    const part = s.t * (s.over.length - 1);
    const i = Math.min(s.over.length - 2, Math.floor(part));
    const over = s.over[i] + (s.over[i + 1] - s.over[i]) * (part - i);
    this.position.y += over * THREE.MathUtils.smoothstep(s.lifted, 0, 1);
    // The head turns to the place early, and stays on it all the way in.
    const lx = s.look.x - this.position.x;
    const ly = s.look.y - this.position.y;
    const lz = s.look.z - this.position.z;
    const wantYaw = Math.atan2(-lx, -lz);
    const wantPitch = Math.atan2(ly, Math.hypot(lx, lz));
    const look = Math.min(1, s.t * (s.falling ? 1.35 : 2.2));
    const k = look * look * (3 - 2 * look);
    const before = this.yaw;
    this.yaw =
      s.yaw +
      Math.atan2(Math.sin(wantYaw - s.yaw), Math.cos(wantYaw - s.yaw)) * k;
    this.pitch = s.pitch + (wantPitch - s.pitch) * k;
    // Lean into the turn, as anything that flies does.
    const rate =
      Math.atan2(Math.sin(this.yaw - before), Math.cos(this.yaw - before)) /
      Math.max(dt, 1e-3);
    this.roll +=
      (THREE.MathUtils.clamp(rate * FLY.bank, -FLY.bankMost, FLY.bankMost) -
        this.roll) *
      (1 - Math.exp(-4 * dt));
    if (s.t >= 1) {
      this.swoop = null;
      if (s.lands !== undefined) {
        // The last hair's breadth is a step down.
        this.arrived = s.lands;
      }
      if (s.then) {
        // The camera comes in or goes out to where theirs was, and is not
        // there at once.
        const {zooming} = this;
        this.goBack(s.then);
        this.zooming = zooming;
      }
    }
    return true;
  }
}
