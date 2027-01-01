import * as THREE from "three";
import deltaUrl from "../assets/delta.glb";
import fulviaUrl from "../assets/fulvia.glb";
import kartUrl from "../assets/kart.glb";
import stratosUrl from "../assets/stratos.glb";
import {
  BIKES,
  FAR_OFF,
  HEADLIGHTS,
  KART,
  KARTS,
  RALLY,
  RAMP,
  UP_CLOSE,
} from "../config";
import {UpClose, fitWithin} from "../render/upClose";
import type {Driven, FlyCamera} from "../core/flyCamera";
import {shadowPicture} from "../horses/herd";
import type {Mount} from "../horses/herd";
import type {Drops} from "../play/drops";
import type {Loose} from "../play/skid";
import {inTurn, startsNear} from "../core/inTurn";
import {openModel, sendFor} from "../render/models";
import {onlyOnCard} from "../render/builder";
import {dress} from "../render/lit";
import type {Bounds} from "../world/forceField";
import {InTheWay, banks, lowWalls} from "../world/lowWalls";
import {slides} from "../world/slides";
import {Touch, solids} from "../world/solids";
import {stems} from "../world/stems";
import {farOff} from "./farOff";
import {Marks} from "./marks";
import {bikeLamp, bikeShape} from "./bikeShape";
import {lampsOf} from "./lamps";
import {KartBody} from "./physics";
import type {Machine} from "./physics";

// The go-karts in the car park across from Perryville. Walk up to one and there
// is a button to get in; then the stick is the steering wheel and the pedals.
// It is left wherever it is got out of, until they cannot see it, and then it
// is back where it was parked. How it goes is in physics.ts: this is
// what it goes on and into, and what there is to see.
//
// It is stopped by whatever would stop one. Walls, hedges, trees and posts it
// bounces off; and the water it will not go into at all, by a slip or off the
// end of a quay.

/** One of the rally cars, which go by the same rules as the kart does. */
export type Car = (typeof RALLY.cars)[number];
/** Or one of the bicycles. */
export type Bike = (typeof BIKES.all)[number];
/** Or which of the go-karts it is. */
export type Livery = (typeof KARTS)[number];

/** The go-kart as it was made, which they are all copies of. */
let made: Promise<THREE.Object3D> | null = null;
function oneKart(): Promise<THREE.Object3D> {
  made ??= openModel(kartUrl).then(({scene}) => scene);
  return made.then(scene => {
    const copy = scene.clone(true);
    // The shapes can be shared, but not what they are painted with.
    const own = new Map<THREE.Material, THREE.Material>();
    copy.traverse(o => {
      if (o instanceof THREE.Mesh) {
        const was = o.material as THREE.Material;
        own.set(was, own.get(was) ?? was.clone());
        o.material = own.get(was);
      }
    });
    return copy;
  });
}

const LOOKS: Record<Car["id"], string> = {
  stratos: stratosUrl,
  fulvia: fulviaUrl,
  delta: deltaUrl,
};

/** The two on a go-kart, to be seen by day as well: a pot on a stalk each. */
function kartLamps(): THREE.Group {
  const pots = new THREE.Group();
  const black = new THREE.MeshStandardMaterial({
    color: 0x17181b,
    roughness: 0.5,
  });
  const glass = new THREE.MeshStandardMaterial({
    color: 0xe8eef0,
    roughness: 0.1,
  });
  for (const [, x, y, z, across] of HEADLIGHTS.on.kart) {
    const pot = new THREE.CylinderGeometry(across / 2 + 0.006, 0.028, 0.06, 20)
      .rotateX(-Math.PI / 2)
      .translate(x, y, z + 0.032);
    const stalk = new THREE.CylinderGeometry(0.009, 0.009, 0.09, 8).translate(
      x,
      y - 0.06,
      z + 0.04,
    );
    const front = new THREE.CircleGeometry(across / 2, 20)
      .rotateY(Math.PI)
      .translate(x, y, z);
    pots.add(
      new THREE.Mesh(pot, black),
      new THREE.Mesh(stalk, black),
      new THREE.Mesh(front, glass),
    );
  }
  return pots;
}

/** What it has to ask about the town. */
export interface Tarmac {
  /** The height of whatever a wheel would be on there, coming from `y`. */
  floor(x: number, z: number, y: number): number;
  kind(x: number, z: number, floor: number): Loose;
  /** Whether that is water. */
  wet(x: number, z: number, floor: number): boolean;
  /** Whether whoever is playing can see a kart that is there. */
  sees(x: number, y: number, z: number): boolean;
}

const SMOKE = new THREE.Color(0xd9d9d6);
const SOIL = [0x4d6b2b, 0x5b4630].map(c => new THREE.Color(c));
const SAND = [0xc9b183, 0xb59a6b].map(c => new THREE.Color(c));

interface Spot {
  x: number;
  z: number;
  yaw: number;
}

/** Downloads whichever of them are parked where somebody is about to be. */
export function sendForKarts(): void {
  if (KARTS.some(({parked}) => startsNear(parked.x, parked.z))) {
    sendFor(kartUrl);
  }
  for (const {id, spec} of RALLY.cars) {
    if (startsNear(spec.parked.x, spec.parked.z)) {
      sendFor(LOOKS[id]);
    }
  }
}

/** The pieces of it that move. */
export interface KartParts {
  /** What each front wheel turns on; on a bicycle that is the `steering`. */
  left: THREE.Object3D | null;
  right: THREE.Object3D | null;
  wheelLeft: THREE.Object3D;
  wheelRight: THREE.Object3D;
  axle: THREE.Object3D;
  steering: THREE.Object3D;
  upright: THREE.Quaternion;
  /** Of a bicycle: what goes round with the pedals, and the two of those. */
  crank: THREE.Object3D | null;
  pedals: ReadonlyArray<THREE.Object3D>;
}

/** Finds them in the model, or in a copy of it. */
export function partsOf(root: THREE.Object3D): KartParts {
  const part = (name: string): THREE.Object3D => {
    const o = root.getObjectByName(name);
    if (!o) {
      throw new Error(`the kart has no "${name}"`);
    }
    return o;
  };
  if (root.getObjectByName("fork")) {
    const fork = part("fork");
    const front = part("wheel_front");
    return {
      left: null,
      right: null,
      wheelLeft: front,
      wheelRight: front,
      axle: part("wheel_back"),
      steering: fork,
      upright: fork.quaternion.clone(),
      crank: part("crank"),
      pedals: [part("pedal_L"), part("pedal_R")],
    };
  }
  const steering = part("steering");
  return {
    crank: null,
    pedals: [],
    left: part("steer_L"),
    right: part("steer_R"),
    wheelLeft: part("wheel_FL"),
    wheelRight: part("wheel_FR"),
    axle: part("axle"),
    steering,
    upright: steering.quaternion.clone(),
  };
}

const tilted = new THREE.Quaternion();
const upwards = new THREE.Vector3(0, 1, 0);

/** Puts a kart where its body is, with whoever is in it. */
export function showKart(
  body: KartBody,
  model: THREE.Object3D,
  shadow: THREE.Object3D,
  mount: Mount,
  parts: KartParts | null,
): void {
  model.position.set(body.x, body.y, body.z);
  model.rotation.set(body.pitch, body.yaw, body.lean - body.roll, "YXZ");
  shadow.position.set(body.x, body.y + 0.03, body.z);
  shadow.quaternion.copy(model.quaternion);
  const {seat, turns} = body.spec;
  mount.seat
    .set(seat.side, seat.high, seat.back)
    .applyQuaternion(model.quaternion);
  mount.seat.add(model.position);
  mount.yaw = body.yaw;
  mount.speed = Math.abs(body.speed);
  const {kart} = mount;
  if (kart) {
    kart.steer = body.lock * turns;
    kart.gas = Math.max(0, body.gas);
    kart.brake = body.braking;
    kart.cranks = body.cranks;
    kart.tuck = body.tuck;
  }
  if (parts) {
    if (parts.left && parts.right) {
      parts.left.rotation.y = body.locks[0];
      parts.right.rotation.y = body.locks[1];
    }
    if (parts.crank) {
      parts.crank.rotation.x = -body.cranks;
      parts.pedals.forEach(p => (p.rotation.x = body.cranks));
    }
    parts.wheelLeft.rotation.x = -body.turnedFront;
    parts.wheelRight.rotation.x = -body.turnedFront;
    parts.axle.rotation.x = -body.turnedBack;
    tilted.setFromAxisAngle(upwards, body.lock * turns);
    parts.steering.quaternion.copy(parts.upright).multiply(tilted);
  }
}

/** Pedals and leans a bicycle, for `dt` seconds. `over` is how far it would lean
 *  if it were going fast enough, radians, left being more than nothing. */
export function balance(body: KartBody, over: number, dt: number): void {
  const {bike, wheels} = body.spec;
  if (bike) {
    const lean = THREE.MathUtils.clamp(over, -bike.most, bike.most);
    body.lean += (lean - body.lean) * (1 - Math.exp(-bike.quick * dt));
    if (body.gas > 0.05) {
      body.cranks += ((body.speed / wheels.back) * dt) / bike.gear;
    }
  }
}

/** Something that keeps it in: how far a spot is outside, and the way back. */
export interface Fence {
  nx: number;
  nz: number;
  deep: number;
}

export class Kart implements Driven {
  readonly group = new THREE.Group();
  readonly body: KartBody;
  readonly at = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  /** To go on the head of whoever is driving: the shell, which is to be the
   *  colour of their top, and the rest of it. */
  helmet: THREE.Object3D | null = null;
  readonly mount: Mount;
  readonly spec: Machine;
  /** Where its middle and its wheels are. */
  private readonly spots: ReadonlyArray<readonly [number, number]>;
  /** Told when it hits something, how hard, metres a second. */
  onBump: (hard: number) => void = () => {};
  readonly model = new THREE.Group();
  /** What is shown in place of that from far off: see farOff.ts. */
  private far: THREE.Mesh | null = null;
  /** Near enough to be seen at all. */
  private seen = false;
  private readonly marks = new Marks();
  private readonly shadow: THREE.Mesh;
  private parts: KartParts | null = null;
  private paint: UpClose | null = null;
  private expected = false;
  private needles: Record<"speed" | "revs", THREE.Object3D> | null = null;
  private readonly glass: Array<THREE.Material> = [];
  private readonly tail: Array<THREE.MeshStandardMaterial> = [];
  /** Its headlights: see lamps.ts. */
  lamps: THREE.Object3D | null = null;
  /** In a race: what keeps it on the track; and somebody else's hands and feet
   *  on it, before the start and after the end. */
  fence: ((x: number, z: number) => Fence | null) | null = null;
  robot: {turn: number; pedals: number; lever: boolean} | null = null;
  /** A bicycle: how far the bar for its speed is pushed, from 0 to 1, and
   *  whether the stick is on its way to pushing it. */
  private pushed = 0;
  private setsOff = false;
  private wasAhead = false;
  private offered = false;
  private leaving = false;
  private asleep = false;
  /** Seconds since they got in, for the rev that it gives then. */
  private started = Infinity;
  private driver = false;
  /** Got out of only for a moment. */
  private held = false;
  /** It has been driven off from where it is parked; for how long nobody has
   *  seen it; seconds until that is looked at again; and for how many it is
   *  to stay, as they are on their way to it. */
  private astray = false;
  private unseen = 0;
  private nextLook = 0;
  private stays = 0;
  private touching = false;
  private puffs = 0;
  /** The last place where nothing was wrong. */
  private readonly good = {x: 0, z: 0, yaw: 0};
  /** The last few places where it was touching nothing at all, and what it has
   *  tried since it last got anywhere: seconds of forwards, and of back. */
  private readonly trail: Array<Spot> = [];
  private readonly tried = {
    ...{x: 0, z: 0, yaw: 0, on: 0, back: 0},
    /** Whether it has touched anything since. */
    met: false,
  };
  private readonly ball = new THREE.Vector3();
  private readonly touch: Touch = {x: 0, z: 0, solid: null};
  private readonly found: InTheWay = {share: 0, top: 0};
  private readonly spare = new THREE.Vector3();

  /** Seconds since the last change of gear began, and which it was in. */
  private shifted = Infinity;
  private gear = 0;

  constructor(
    private readonly town: Tarmac,
    private readonly drops: Drops,
    private readonly bounds: Bounds,
    /** One of the rally cars, or nothing for the go-kart. */
    readonly car: Car | null = null,
    readonly bike: Bike | null = null,
    readonly livery: Livery = KARTS[0],
  ) {
    this.spec =
      car?.spec ??
      (bike
        ? {...BIKES.spec, parked: bike.parked}
        : {...KART, parked: livery.parked});
    this.body = new KartBody(this.spec);
    const {body} = this;
    this.spots = [[0, 0], ...body.wheels.map(w => [w.a, w.b] as const)];
    this.park();
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(...this.spec.shade).rotateX(-Math.PI / 2),
      shadowPicture(),
    );
    this.shadow.renderOrder = 1;
    this.group.add(this.model, this.shadow, this.marks.mesh);
    this.mount = {
      seat: new THREE.Vector3(),
      yaw: body.yaw,
      tip: 0,
      speed: 0,
      kart: {
        fit: this.spec,
        shift: 0,
        cranks: 0,
        tuck: 0,
        foot: 0,
        frame: this.model.quaternion,
        at: this.model.position,
        steer: 0,
        gas: 0,
        brake: 0,
      },
    };
    this.show();
  }

  /** One of the cars. What it is painted with is kept as it was sent, which is a
   *  quarter of a megabyte and not the sixteen that it comes to, and is got
   *  out when somebody comes near: see render/upClose.ts. */
  private async rallyCar(id: Car["id"]): Promise<THREE.Group> {
    const {scene, parser} = await openModel(LOOKS[id]);
    const painted = new Set<THREE.MeshStandardMaterial>();
    scene.traverse(o => {
      const m = o instanceof THREE.Mesh ? o.material : null;
      if (m instanceof THREE.MeshStandardMaterial && m.map) {
        painted.add(m);
      }
    });
    const [{map}] = painted;
    const which = parser.associations.get(map!)?.textures ?? 0;
    const {source} = parser.json.textures[which];
    const {bufferView, mimeType} = parser.json.images[source];
    const packed = new Blob(
      [(await parser.getDependency("bufferView", bufferView)) as ArrayBuffer],
      {type: mimeType},
    );
    this.paint = new UpClose(RALLY.mainly[id], UP_CLOSE.car, async () => {
      const whole = await createImageBitmap(packed, {
        colorSpaceConversion: "none",
      });
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = fitWithin(whole.width, whole.height);
      const g = canvas.getContext("2d")!;
      g.imageSmoothingQuality = "high";
      g.drawImage(whole, 0, 0, canvas.width, canvas.height);
      whole.close();
      const picture = new THREE.CanvasTexture(canvas);
      picture.flipY = false;
      picture.colorSpace = THREE.SRGBColorSpace;
      picture.wrapS = map!.wrapS;
      picture.wrapT = map!.wrapT;
      picture.anisotropy = map!.anisotropy;
      return picture;
    });
    painted.forEach(m => this.paint?.wear(m));
    if (this.expected) {
      this.paint.expect();
    }
    const image = map!.image as unknown;
    if (image instanceof ImageBitmap) {
      image.close();
    }
    return scene;
  }

  /** Somebody has picked it from the menu, and is on their way: what it is
   *  painted with is got out now, or as soon as the car itself has come. */
  expect(): void {
    this.expected = true;
    this.paint?.expect();
  }

  /** How far one that looks like this is from whoever is looking. */
  seenFrom(metres: number): void {
    this.paint?.seenFrom(metres);
  }

  /** Fetches what it looks like. Until then there is nothing there. */
  load(): Promise<void> {
    const {x, z} = this.spec.parked;
    return inTurn(() => this.fetch(), startsNear(x, z));
  }

  private async fetch(): Promise<void> {
    const {car, bike} = this;
    const scene = bike
      ? new THREE.Group().add(bikeShape(bike.paint, bike.basket))
      : car
        ? await this.rallyCar(car.id)
        : await oneKart();
    if (!car && !bike) {
      scene.getObjectByName("kart")?.add(kartLamps());
    }
    const {paint} = this.livery;
    const known = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    scene.traverse(o => {
      if (!(o instanceof THREE.Mesh)) {
        return;
      }
      o.receiveShadow = true;
      const was = o.material as THREE.MeshStandardMaterial;
      let made = known.get(was);
      if (!made) {
        made = was;
        // There is no sky for metal to be a mirror of, and it would be black.
        made.metalness *= this.spec.shine;
        if (made.name === "paint" && !car && !bike && paint !== null) {
          made.color.set(paint);
        }
        if (!made.defines || !("NO_FIGURE" in made.defines)) {
          made.defines = {...made.defines, NO_FIGURE: ""};
          dress(made);
        }
        known.set(was, made);
        if (made.name === "tail") {
          this.tail.push(made);
        }
        if (made.name === "glass") {
          made.userData.opacity = made.opacity;
          this.glass.push(made);
        }
      }
      o.material = made;
    });
    const part = (name: string): THREE.Object3D => {
      const o = scene.getObjectByName(name);
      if (!o) {
        throw new Error(`the kart has no "${name}"`);
      }
      return o;
    };
    if (!car && !bike) {
      const hat = new THREE.Group();
      // It looks north as it was made, and the person looks south.
      hat.rotation.y = Math.PI;
      hat.add(part("helmet"), part("visor"));
      this.helmet = hat;
    }
    this.parts = partsOf(scene);
    if (this.car) {
      this.needles = {speed: part("needle_speed"), revs: part("needle_revs")};
    }
    const all = part(car ? "car" : bike ? "bike" : "kart");
    if (bike) {
      const [x, y, z] = bikeLamp(bike.basket);
      this.lamps = lampsOf([["cycle", x, y, z, 0.054, 0]]);
      // It is on what turns with the bars, which leans back.
      const fork = part("fork");
      fork.updateWorldMatrix(true, false);
      this.lamps.applyMatrix4(fork.matrixWorld.clone().invert());
      fork.add(this.lamps);
    } else {
      this.lamps = lampsOf(HEADLIGHTS.on[car?.id ?? "kart"]);
      all.add(this.lamps);
    }
    scene.updateMatrixWorld(true);
    this.far = farOff(
      all,
      car ? FAR_OFF.car.cube : FAR_OFF.kart.cube,
      car && RALLY.mainly[car.id],
    );
    this.far.visible = false;
    if (!bike) {
      // Nor the helmet, which has gone from it: that is thrown away with
      // whoever wears a copy, and its shadow is made from the corners.
      onlyOnCard(all);
    }
    // Not in the model, which others are copied from.
    this.group.add(this.far);
    this.model.add(all);
    this.show();
  }

  /** All that is to be seen of it, once that has been fetched. */
  get looks(): THREE.Object3D | null {
    return this.parts ? this.model : null;
  }

  /** How the steering wheel is when it is straight ahead. */
  get upright(): THREE.Quaternion {
    return this.parts?.upright ?? new THREE.Quaternion();
  }

  /** Whether it is near enough to get into, and there to be got into. */
  get near(): boolean {
    return this.offered && this.parts !== null;
  }
  /** And how near they are, metres. */
  off = Infinity;

  /** How it lies. */
  get frame(): THREE.Quaternion {
    return this.model.quaternion;
  }

  /** Somebody is in it, or has only got down to change their clothes. */
  get used(): boolean {
    return this.driver || this.held;
  }

  /** The lights at the back, with as much of them on as that. */
  glow(on: number): void {
    for (const m of this.tail) {
      m.emissiveIntensity = 1 + on * HEADLIGHTS.tail;
    }
  }

  /** Seen from the driver's seat, or from outside. */
  look(inside: boolean): void {
    for (const m of this.glass) {
      m.opacity = inside ? 0.06 : m.userData.opacity;
    }
  }

  /** The hand that goes down to the gear lever each time there is a change,
   *  and back up to the wheel. */
  private changeGear(dt: number): void {
    const {gear} = this.body;
    const {down, there, up} = RALLY.shift;
    const {kart} = this.mount;
    this.shifted += dt;
    if (gear !== this.gear) {
      this.gear = gear;
      // Down there already, it stays for the next one.
      this.shifted = this.shifted < down + there ? down : 0;
    }
    if (kart) {
      kart.shift =
        this.driver && this.car
          ? Math.min(
              THREE.MathUtils.smoothstep(this.shifted, 0, down),
              1 -
                THREE.MathUtils.smoothstep(
                  this.shifted,
                  down + there,
                  down + there + up,
                ),
            )
          : 0;
    }
  }

  /** A bicycle leans into a bend, over on to a foot when it stops, and on to its
   *  stand or its wall when it is left. */
  private steady(dt: number): void {
    const {bike} = this.spec;
    const {body} = this;
    const {kart} = this.mount;
    if (!bike || !kart) {
      return;
    }
    const {speed, spin} = body;
    const stops = this.driver && Math.abs(speed) < 0.6 && body.gas <= 0;
    kart.foot += ((stops ? 1 : 0) - kart.foot) * (1 - Math.exp(-8 * dt));
    const left = this.astray ? bike.stand : bike.wall;
    const over = this.driver
      ? Math.atan((speed * spin) / this.spec.gravity) + 0.1 * kart.foot
      : left;
    const was = body.lean;
    balance(body, over, dt);
    if (body.lean !== was) {
      this.show();
    }
  }

  /** The needles of the two big clocks go most of the way round. */
  private readClocks(): void {
    const {needles, body, spec} = this;
    const {gearbox, engine} = spec;
    if (needles && gearbox) {
      const round = (270 * Math.PI) / 180;
      needles.speed.rotation.z =
        -round * Math.min(1, Math.abs(body.speed) / (engine.most * 1.15));
      needles.revs.rotation.z =
        -round * Math.min(1, this.heard.rpm / (gearbox.limit * 1.12));
    }
  }

  /** What the engine is to be heard doing. That is what it is doing, but for
   *  one rev out of gear on getting in, unless they are already away. */
  get heard(): {rpm: number; gas: number; boost: number} {
    const {body, spec, started} = this;
    const now = {
      rpm: body.rpm,
      gas: Math.max(0, body.gas),
      boost: body.boost,
    };
    const {after, up, down, lasts, most} = RALLY.blip;
    const t = started - after;
    if (!spec.gearbox || t < 0 || t > lasts) {
      return now;
    }
    const {limit, idle, turbo} = spec.gearbox;
    // It jumps up while the foot is down, and then sinks back.
    const rises = 1 - (1 - Math.min(1, t / up)) ** 2;
    const share = rises * Math.exp(-Math.max(0, t - up) / down);
    const foot = t < up ? 1 : 0;
    return {
      rpm: Math.max(now.rpm, idle + (limit * most - idle) * share),
      gas: Math.max(now.gas, foot),
      boost: Math.max(now.boost, turbo ? foot * rises * 0.8 : 0),
    };
  }

  /** It is to have its shadow drawn without anybody on it. */
  get casts(): boolean {
    return this.seen && !this.driver;
  }

  /** For whoever draws the shadow of the two of them. */
  get under(): THREE.Object3D | null {
    return this.driver ? this.model : null;
  }

  /** How fast the engine is turning, from 0 to 1, and how much the tyres are
   *  sliding, on something they would squeal on. */
  get revs(): number {
    const {drive, gas} = this.body;
    return Math.min(1, Math.abs(drive) / this.spec.engine.most + 0.12 * gas);
  }
  get squeal(): number {
    const {wheels} = this.body;
    return Math.max(...wheels.map(w => (w.on === "road" ? w.scrub : 0)));
  }

  /** Somebody has set off for it: it waits there for them so long, seconds. */
  waitFor(seconds: number): void {
    this.stays = seconds;
  }

  /** Stood where it is kept. */
  private park(): void {
    const {x, z, yaw} = this.spec.parked;
    this.put(x, this.town.floor(x, z, 1000), z, yaw);
    this.astray = false;
  }

  goes(x: number, y: number, z: number): boolean {
    const floor = this.town.floor(x, z, y);
    return Math.abs(floor - y) < 0.4 && !this.town.wet(x, z, floor);
  }

  put(x: number, y: number, z: number, yaw: number): void {
    const {body} = this;
    Object.assign(body, {x, y, z, yaw});
    this.feel();
    body.put(x, z, yaw);
    for (const w of body.wheels) {
      w.scrub = 0;
    }
    Object.assign(this.good, {x, z, yaw});
    this.anew();
    this.trail.length = 0;
  }

  /** Back to where it is kept, once nobody would see it go or see it come. */
  private goBack(dt: number): void {
    this.stays -= dt;
    if (this.driver || !this.asleep || !this.astray || this.stays > 0) {
      this.unseen = 0;
      return;
    }
    this.unseen += dt;
    this.nextLook -= dt;
    if (this.nextLook > 0) {
      return;
    }
    const {after, every} = this.spec.returns;
    this.nextLook = every;
    const {at, town} = this;
    const {x, z} = this.spec.parked;
    if (
      town.sees(at.x, at.y, at.z) ||
      town.sees(x, town.floor(x, z, 1000), z)
    ) {
      this.unseen = 0;
    } else if (this.unseen > after) {
      this.park();
      this.show();
    }
  }

  getIn(fly: FlyCamera): void {
    if (this.offered) {
      this.offered = this.leaving = this.asleep = false;
      this.astray = true;
      // It is started, and not running already.
      this.body.rpm = 0;
      this.started = 0;
      this.push = 0;
      fly.drive(this);
    }
  }

  /** In it from wherever they are: they are off to a race. */
  seat(fly: FlyCamera): void {
    this.held = false;
    this.waitFor(0);
    this.offered = true;
    this.getIn(fly);
  }

  /** They are about to be out of it, but only for a moment: it is not to go
   *  back to where it is kept. */
  hold(): void {
    this.held = this.driver && !this.leaving;
    if (this.held) {
      this.waitFor(Infinity);
    }
  }

  /** In again, wherever it has rolled to. */
  backIn(fly: FlyCamera): void {
    if (this.held) {
      this.held = false;
      this.waitFor(0);
      this.offered = true;
      this.getIn(fly);
      // It was running all along.
      this.started = Infinity;
    }
  }

  /** Out again: as soon as it has stopped, which it does first. */
  getOut(): void {
    this.leaving = true;
  }

  /** Or there and then, wherever it was off to. */
  hopOut(): void {
    Object.assign(this.body, {vx: 0, vz: 0, spin: 0, drive: 0});
    this.leaving = true;
  }

  get yaw(): number {
    return this.body.yaw;
  }

  /** One frame of being driven. False once they are getting out. */
  go(turn: number, asked: number | null, lever: boolean, dt: number): boolean {
    const {robot, body, bike} = this;
    const pedals = asked ?? 0;
    if (bike) {
      body.tuck +=
        (this.pushed - body.tuck) * (1 - Math.exp(-BIKES.bar.leans * dt));
    }
    if (robot) {
      if (Math.abs(body.speed) > 1) {
        // Over the line, and somebody else has the brakes.
        this.push = 0;
      }
      this.move(robot.turn, robot.pedals, false, dt, robot.lever);
    } else if (bike && asked !== null && !this.leaving) {
      const go = this.byBar(turn, pedals, dt);
      this.move(turn, go ?? 0, go === null, dt, lever);
    } else {
      this.move(turn, pedals, this.leaving, dt, lever);
    }
    return !(this.leaving && Math.hypot(this.body.vx, this.body.vz) < 0.7);
  }

  get push(): number {
    return this.pushed;
  }
  set push(to: number) {
    this.pushed = THREE.MathUtils.clamp(to, 0, 1);
    this.setsOff = false;
  }

  /** What to do with the pedals to go as fast as the bar says, or null to stand
   *  there. The stick is for steering. Pushed up from a standstill it sets off,
   *  though, and pulled down it stops and then goes back, as whoever has just
   *  got off a kart would try it. */
  private byBar(turn: number, pedals: number, dt: number): number | null {
    const {starts, rises, falls, full, chases, slows, stick} = BIKES.bar;
    const ahead = pedals > stick && pedals > Math.abs(turn);
    if (ahead && !this.wasAhead && this.pushed === 0) {
      this.setsOff = true;
    }
    this.wasAhead = ahead;
    this.setsOff &&= ahead && this.pushed < starts;
    if (this.setsOff) {
      this.pushed = Math.min(starts, this.pushed + dt / rises);
    }
    const back = pedals < -stick && -pedals > Math.abs(turn);
    if (back) {
      this.push = this.pushed - dt / falls;
    }
    const {speed, top} = this.body;
    if (this.pushed === 0) {
      return back ? pedals : speed > 0.8 ? -1 : null;
    }
    if (this.pushed > full) {
      return 1;
    }
    const short = this.pushed * top - speed;
    return THREE.MathUtils.clamp(short * (short > 0 ? chases : slows), -1, 1);
  }

  update(fly: FlyCamera, camera: THREE.Vector3, dt: number): void {
    this.driver = fly.driven === this;
    const {body, at} = this;
    if (!this.driver && !this.asleep) {
      // Nobody in it: the brake is on, until it has stopped.
      this.move(0, 0, true, dt);
      this.asleep =
        !body.flying && body.vx === 0 && body.vz === 0 && body.lock === 0;
    }
    this.goBack(dt);
    this.offered = false;
    const {doing} = fly;
    const level = Math.abs(doing.feet.y - at.y) < 1.2;
    if (
      !this.driver &&
      this.parts &&
      doing.way === "foot" &&
      level &&
      !fly.riding
    ) {
      this.off = Math.hypot(doing.feet.x - at.x, doing.feet.z - at.z);
      this.offered = this.off < this.spec.reach;
      this.keepOut(fly);
    }
    const away = Math.hypot(at.x - camera.x, at.z - camera.z);
    const seen = away < this.spec.seenFrom && this.parts !== null;
    this.seenFrom(away);
    this.seen = seen;
    this.showFar(seen && !this.driver, camera);
    // A bicycle has a real one, which is not round: person/figure.ts.
    this.shadow.visible = seen && !this.driver && !body.flying && !this.bike;
    this.marks.update(body, dt);
    this.started += dt;
    this.changeGear(dt);
    this.steady(dt);
    this.readClocks();
    this.kick(dt);
  }

  /** Which of the two is shown. From up in the air it may be far off and still
   *  nearly underneath. */
  private showFar(may: boolean, camera: THREE.Vector3): void {
    const {far, model, at} = this;
    if (far) {
      const from = this.car ? FAR_OFF.car.from : FAR_OFF.kart.from;
      far.visible =
        may && at.distanceTo(camera) > from * (far.visible ? FAR_OFF.back : 1);
      far.position.copy(model.position);
      far.quaternion.copy(model.quaternion);
    }
    model.visible = this.seen && !far?.visible;
  }

  private move(
    turn: number,
    pedals: number,
    held: boolean,
    dt: number,
    lever = false,
  ): void {
    const {body} = this;
    // Never so far at once that it could be through a wall.
    const fast = Math.hypot(body.vx, body.vz);
    const n = Math.max(
      1,
      Math.ceil(dt * 60 - 0.05),
      Math.ceil((fast * dt) / this.spec.bumpers.stride),
    );
    for (let k = 0; k < n; k++) {
      this.feel();
      body.step(turn, pedals, held, dt / n, lever);
      if (body.thump > 1.5) {
        this.onBump(body.thump * 0.6);
      }
      this.stopAt();
      this.unwedge(held ? 0 : pedals, dt / n);
    }
    this.show();
  }

  /** What is under each wheel. */
  private feel(): void {
    const {body, town} = this;
    const sin = Math.sin(body.yaw);
    const cos = Math.cos(body.yaw);
    // A ramp is so steep that the wheels in front are well over the rest of it,
    // further than it would ever step up.
    const {axles} = this.spec;
    const most = body.y + 0.5 + axles * RAMP.steepest;
    body.ramp = [-axles, 0, axles].some(
      a => slides.ramp(body.x - sin * a, body.z - cos * a, most) > body.y - 0.6,
    );
    const floor = (x: number, z: number): number =>
      Math.max(
        town.floor(x, z, body.y),
        body.ramp ? slides.ramp(x, z, most) : -Infinity,
      );
    body.belly = Math.min(
      floor(body.x, body.z),
      body.y + (body.ramp ? 1 : 0.3),
    );
    const far = this.spec.hill;
    const at = (a: number, b: number): number =>
      THREE.MathUtils.clamp(
        town.floor(
          body.x - sin * a - cos * b,
          body.z - cos * a + sin * b,
          body.y,
        ) - body.y,
        -far,
        far,
      );
    body.hill = [
      (at(far, 0) - at(-far, 0)) / (2 * far),
      (at(0, far) - at(0, -far)) / (2 * far),
    ];
    if (body.ramp || body.ramped) {
      // That is no kerb, though it is no longer than one.
      body.hill = null;
    }
    for (const w of body.wheels) {
      const x = body.x - sin * w.a - cos * w.b;
      const z = body.z - cos * w.a + sin * w.b;
      const high = floor(x, z);
      // The bottom of a drop that it is only looking over, or up a wall that
      // it is only touching, is not under the wheel yet.
      w.high = THREE.MathUtils.clamp(high, body.y - 0.5, body.y + 0.3);
      if (body.flying || body.ramp) {
        w.high = high;
      }
      const kind = town.kind(x, z, high);
      w.on = kind === "grass" ? "grass" : kind === "sand" ? "sand" : "road";
    }
  }

  /** Out of whatever it has gone into, with a bump. */
  private stopAt(): void {
    const {body, ball, touch, town, good, bounds} = this;
    const fx = -Math.sin(body.yaw);
    const fz = -Math.cos(body.yaw);
    const cameX = body.x;
    const cameZ = body.z;
    let hard = 0;
    let hits = 0;
    /** Moves it by `deep` along `n`, for something met at a spot. */
    const hit = (
      x: number,
      z: number,
      nx: number,
      nz: number,
      deep: number,
    ): void => {
      body.x += nx * deep;
      body.z += nz * deep;
      hits++;
      hard = Math.max(hard, body.strike(x, z, nx, nz));
    };

    const {balls, radius, over} = this.spec.bumpers;
    let stuck = false;
    for (const a of balls) {
      const x = body.x + fx * a;
      const z = body.z + fz * a;
      ball.set(x, body.y + over, z);
      // What there is to run up is for the wheels: its sides are below.
      stuck = !solids.clear(ball, radius, touch, true, false) || stuck;
      const dx = ball.x - x;
      const dz = ball.z - z;
      const deep = Math.sqrt(dx * dx + dz * dz);
      if (deep > 1e-3) {
        const [nx, nz] = [dx / deep, dz / deep];
        hit(x - nx * radius, z - nz * radius, nx, nz, deep);
      }
      const post = stems.touching(x, z, radius);
      if (post) {
        const px = x - post.x;
        const pz = z - post.z;
        const far = Math.sqrt(px * px + pz * pz) || 1;
        hit(
          post.x,
          post.z,
          px / far,
          pz / far,
          Math.max(0, radius + post.thick - far),
        );
      }
    }

    // Garden walls and hedges, which are only lines; the edge of the water;
    // and anything too steep to be a road. Asked at each corner.
    const {found} = this;
    const {long, wide, step} = this.spec.bumpers;
    for (const [a, b] of [
      [long, wide],
      [long, -wide],
      [-long, wide],
      [-long, -wide],
      [long, 0],
      [-long, 0],
    ]) {
      const x = body.x + fx * a + fz * b;
      const z = body.z + fz * a - fx * b;
      const top = body.y + step;
      const kept = this.fence?.(x, z);
      if (kept) {
        hit(x, z, kept.nx, kept.nz, kept.deep);
        continue;
      }
      const side = slides.side(body, {x, z}, body.y + this.spec.bumpers.ledge);
      if (side) {
        const {nx, nz, share} = side;
        const into = -((x - body.x) * nx + (z - body.z) * nz);
        hit(x, z, nx, nz, into * (1 - share));
        continue;
      }
      // Off the ground as well, or it would hop into the middle of a hedge
      // off a bump, and there would be no way on out of it.
      if (
        (lowWalls.crossed(body.x, body.z, x, z, top, found) ||
          banks.crossed(body.x, body.z, x, z, top, found)) &&
        found.x !== undefined &&
        found.z !== undefined
      ) {
        const size = Math.sqrt(found.x * found.x + found.z * found.z) || 1;
        let nx = -found.z / size;
        let nz = found.x / size;
        const wx = x - body.x;
        const wz = z - body.z;
        if (nx * wx + nz * wz > 0) {
          nx = -nx;
          nz = -nz;
        }
        const deep = -(nx * wx + nz * wz) * (1 - found.share);
        hit(x, z, nx, nz, deep);
        continue;
      }
      if (this.shut(x, z)) {
        // Away from it is wherever most of what is round about is dry.
        let nx = 0;
        let nz = 0;
        for (let k = 0; k < 12; k++) {
          const way = (k / 12) * Math.PI * 2;
          const cx = Math.cos(way);
          const cz = Math.sin(way);
          if (!this.shut(x + cx * 0.8, z + cz * 0.8)) {
            nx += cx;
            nz += cz;
          }
        }
        let size = Math.sqrt(nx * nx + nz * nz);
        if (size < 0.5) {
          nx = body.x - x;
          nz = body.z - z;
          size = Math.sqrt(nx * nx + nz * nz) || 1;
        }
        nx /= size;
        nz /= size;
        let deep = 0.04;
        while (deep < 0.8 && this.shut(x + nx * deep, z + nz * deep)) {
          deep += 0.06;
        }
        hit(x, z, nx, nz, deep);
      }
    }
    const inset = 1.5;
    const cx = THREE.MathUtils.clamp(
      body.x,
      bounds.x0 + inset,
      bounds.x1 - inset,
    );
    const cz = THREE.MathUtils.clamp(
      body.z,
      bounds.z0 + inset,
      bounds.z1 - inset,
    );
    if (cx !== body.x || cz !== body.z) {
      const dx = cx - body.x;
      const dz = cz - body.z;
      const deep = Math.sqrt(dx * dx + dz * dz);
      hit(body.x, body.z, dx / deep, dz / deep, deep);
    }

    const {x, z, yaw} = body;
    const floor = town.floor(x, z, body.y);
    const shoved = Math.max(Math.abs(x - cameX), Math.abs(z - cameZ));
    this.touching = hits > 0 || stuck;
    if (
      stuck ||
      shoved > this.spec.bumpers.shove ||
      this.soaked() ||
      floor > body.y + 1
    ) {
      // Nothing for it but back to where it was all right. As that was dry,
      // and wherever it is next is dry or it is put back again, there is no way
      // into the water at all, by speed or by luck.
      this.touching = true;
      Object.assign(body, good);
      body.vx *= -0.2;
      body.vz *= -0.2;
      body.spin = 0;
    } else {
      Object.assign(good, {x, z, yaw});
    }
    if (hard > 0.8) {
      this.onBump(hard);
    }
  }

  /** It has got somewhere: whatever it has tried was before that. */
  private anew(): void {
    const {x, z, yaw} = this.body;
    Object.assign(this.tried, {x, z, yaw, on: 0, back: 0, met: false});
  }

  /** Between a bank and the water there are corners that it can be driven into
   *  and not out of. When neither forwards nor back has got it anywhere, it is
   *  put where it last had room; and if that is no good, further back. */
  private unwedge(pedals: number, dt: number): void {
    const {body, trail, tried, good} = this;
    const {every, most, on, back, one, gets, turns} = this.spec.trail;
    const {x, z, yaw} = body;
    const last = trail[trail.length - 1];
    if (
      !this.touching &&
      !body.flying &&
      (!last || Math.hypot(x - last.x, z - last.z) > every)
    ) {
      trail.push({x, z, yaw});
      if (trail.length > most) {
        trail.shift();
      }
    }
    if (
      Math.hypot(x - tried.x, z - tried.z) > gets ||
      Math.abs(yaw - tried.yaw) > turns
    ) {
      this.anew();
    }
    tried.met = tried.met || this.touching;
    tried.on += pedals > 0.3 ? dt : 0;
    tried.back += pedals < -0.3 ? dt : 0;
    let spot: Spot | undefined;
    const both = tried.on > on && tried.back > back;
    if (tried.met && (both || Math.max(tried.on, tried.back) > one)) {
      do {
        spot = trail.pop();
      } while (
        spot &&
        trail.length > 0 &&
        Math.hypot(x - spot.x, z - spot.z) < this.spec.trail.off
      );
    }
    if (spot) {
      Object.assign(body, spot, {vx: 0, vz: 0, spin: 0, drive: 0});
      Object.assign(good, spot);
      body.y = this.town.floor(spot.x, spot.z, body.y + 1);
      this.feel();
      body.put(spot.x, spot.z, spot.yaw);
      this.anew();
    }
  }

  /** Whether any of it is over the water. */
  private soaked(): boolean {
    const {body, town} = this;
    const sin = Math.sin(body.yaw);
    const cos = Math.cos(body.yaw);
    return this.spots.some(([a, b]) => {
      const x = body.x - sin * a - cos * b;
      const z = body.z - cos * a + sin * b;
      return town.wet(x, z, town.floor(x, z, body.y));
    });
  }

  /** Whether a wheel could not go there: into the water, or up a wall. */
  private shut(x: number, z: number): boolean {
    const {body, town} = this;
    const floor = town.floor(x, z, body.y);
    if (town.wet(x, z, floor)) {
      return true;
    }
    // By how much higher than the slope it is on would have it.
    const dx = x - body.x;
    const dz = z - body.z;
    const along = -dx * Math.sin(body.yaw) - dz * Math.cos(body.yaw);
    const side = -dx * Math.cos(body.yaw) + dz * Math.sin(body.yaw);
    const lie =
      body.y + along * Math.tan(body.pitch) + side * Math.tan(body.roll);
    return floor > lie + this.spec.bumpers.ledge;
  }

  private show(): void {
    const {body, at, model, shadow, mount, parts} = this;
    at.set(body.x, body.y, body.z);
    this.velocity.set(body.vx, body.vy, body.vz);
    showKart(body, model, shadow, mount, parts);
  }

  /** Smoke off the tyres, or whatever they are digging up. */
  private kick(dt: number): void {
    const {body, spare, drops} = this;
    const sin = Math.sin(body.yaw);
    const cos = Math.cos(body.yaw);
    const fast = Math.sqrt(body.vx * body.vx + body.vz * body.vz);
    const clod = body.lever ? this.spec.lever.clods : 1;
    for (const w of body.wheels) {
      const soft = w.on !== "road";
      const much = soft
        ? Math.max(w.scrub, Math.min(1, Math.max(0, fast - 1.5) / 8) * 0.5)
        : Math.max(0, w.scrub - 0.25);
      if (much <= 0 || w.load === 0) {
        continue;
      }
      this.puffs +=
        much * this.spec.smoke * (body.lever ? this.spec.lever.throws : 1) * dt;
      for (; this.puffs >= 1; this.puffs--) {
        spare.set(
          body.x - sin * (w.a - 0.12) - cos * w.b,
          w.high + 0.05,
          body.z - cos * (w.a - 0.12) + sin * w.b,
        );
        const wide = (Math.random() - 0.5) * 1.6;
        const bits = w.on === "sand" ? SAND : SOIL;
        const flies = soft && Math.random() < 0.7;
        drops.add({
          at: spare,
          x: body.vx * 0.25 + cos * wide,
          y: flies
            ? clod * (1 + Math.random() * 2.2)
            : 0.4 + Math.random() * 0.7,
          z: body.vz * 0.25 - sin * wide,
          size: flies
            ? clod * (0.014 + Math.random() * 0.024)
            : 0.16 + much * 0.2,
          lasts: flies ? 0.7 : 0.7 + Math.random() * 0.7,
          color: soft ? bits[Math.random() < 0.6 ? 0 : 1] : SMOKE,
          soft: !flies,
          hard: flies,
          thick: flies ? 1 : soft ? 0.12 : 0.3 * much + 0.08,
          low: w.high - 0.05,
        });
      }
    }
  }

  /** Nobody walks through it. */
  private keepOut(fly: FlyCamera): void {
    const {at, body} = this;
    const {long} = this.spec;
    const fx = -Math.sin(body.yaw);
    const fz = -Math.cos(body.yaw);
    const dx = fly.position.x - at.x;
    const dz = fly.position.z - at.z;
    const along = THREE.MathUtils.clamp(dx * fx + dz * fz, -long, long);
    const ox = dx - fx * along;
    const oz = dz - fz * along;
    const off = Math.hypot(ox, oz);
    if (off < this.spec.wide && off > 1e-4) {
      fly.position.x += (ox / off) * (this.spec.wide - off);
      fly.position.z += (oz / off) * (this.spec.wide - off);
    }
  }
}
