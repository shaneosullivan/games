import * as THREE from "three";
import {BUMP, DIVE, FLY, FOLLOW, LAUNCH, PERSON, TREMOR, VIEW} from "../config";
import type {Doing, Landing} from "../person/person";
import {Glider, Solids} from "../world/solids";
import type {StickInput} from "../../../shared/touchControls";

/** A flight to a place that was tapped. */
interface Swoop {
  from: THREE.Vector3;
  to: THREE.Vector3;
  target: THREE.Vector3;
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
 * else looks round, a pinch goes nearer or further, and two buttons go up and
 * down. With a mouse, a drag with Shift held slides over the ground instead of
 * turning. Flying is faster the higher it is, so that a hop along the quay
 * and a sweep out to the forts are both a few seconds on the stick.
 */
export class FlyCamera {
  readonly position = new THREE.Vector3();
  /** Radians anticlockwise from north (looking down -z), and up from level. */
  yaw = 0;
  pitch = 0;
  /** -1, 0 or 1: what the up and down buttons are asking for. */
  lift = 0;
  /** What the person is doing, for whoever draws them. */
  readonly doing: Doing = {
    feet: new THREE.Vector3(),
    size: 1,
    way: "air",
    velocity: new THREE.Vector3(),
    yaw: 0,
    dive: 0,
    landed: Infinity,
    ready: false,
    launch: 0,
    sprint: 0,
    tremor: {
      at: new THREE.Vector3(),
      lean: new THREE.Vector2(),
      on: "dust",
      power: 0,
    },
  };
  /** Told when they come down out of a dive, or go up off one knee. */
  onBang: (bang: Landing, leaving: boolean) => void = () => {};
  /** Too close to the camera to be drawn. */
  tooClose = false;
  /** Set while somebody is choosing what they look like. They turn round to
   *  be looked at, and nothing else is steered. */
  dressing = false;

  /** On their feet, or falling back on to them; and how fast they fall. */
  private standing = false;
  private falling = 0;
  /** How long the down button has been held, seconds; whether that is long
   *  enough; how far over them the camera has come for it, 0 to 1; and
   *  seconds since they hit the water, if they did. */
  private sinking = 0;
  private diving = false;
  private overhead = 0;
  private wet = Infinity;
  /** Seconds since they were down on one knee with the button held, and
   *  since they went up from it, or Infinity once that is over. */
  private knelt = Infinity;
  private launched = Infinity;
  /** How long they have been down there, seconds. */
  private waited = 0;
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

  private readonly velocity = new THREE.Vector3();
  /** Where it was last known to be clear of everything. */
  private readonly was = new THREE.Vector3();
  private readonly glider: Glider;
  private readonly held = new Set<string>();
  /** The fingers on the glass and not on the stick, in the order they came:
   *  one turns the head, and two pinch. */
  private readonly fingers = new Map<number, {x: number; y: number}>();
  /** While pinching: the way to what is between the fingers, and how far. */
  private pinch: {ray: THREE.Vector3; far: number} | null = null;
  /** While dragging with Shift held: how far off the thing taken hold of is. */
  private grabbed: number | null = null;
  private roll = 0;
  /** The touch that is down, if it might yet be a tap; and the last tap. */
  private pressed: {id: number; x: number; y: number} | null = null;
  private lastTap: {x: number; y: number; t: number} | null = null;
  /** The press that ended a flight, until it is let go. */
  private stopping: number | null = null;
  private swoop: Swoop | null = null;

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly stick: StickInput & {
      inZone(x: number, y: number): boolean;
    },
    private readonly groundAt: (x: number, z: number) => number,
    private readonly solids: Solids,
    private readonly footing: Footing,
    surface: HTMLElement,
  ) {
    this.glider = new Glider(solids);
    surface.addEventListener("pointerdown", this.onDown);
    window.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onUp);
    window.addEventListener("keydown", e => this.held.add(e.key.toLowerCase()));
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
    this.velocity.set(0, 0, 0);
    this.swoop = null;
    this.standing = false;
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
  private size(): number {
    const above =
      this.position.y -
      Math.max(0, this.groundAt(this.position.x, this.position.z));
    const near = VIEW.near + Math.max(0, above) * VIEW.nearPerMetre;
    return Math.max(1, near * FOLLOW.grow);
  }

  /** The height of whatever they would stand on where they are, or of the
   *  bottom of their feet if they were afloat. */
  private floor(): number {
    // Falling fast, by where they were: or they would be past a roof, and in
    // the room under it, before it had been seen to be there.
    const y = this.diving
      ? Math.max(this.position.y, this.from.y)
      : this.position.y;
    return this.under(this.position.x, this.position.z, y);
  }

  /** The same for anywhere, with their eyes at a height of `y`. */
  private under(x: number, z: number, y: number): number {
    const feet = y - FLY.eyeHeight;
    let floor = Math.max(PERSON.floats, this.footing.ground(x, z));
    const most = feet + (feet < -0.3 ? PERSON.climbOut : PERSON.step);
    floor = Math.max(floor, this.footing.deck(x, z, most));
    // A roof is one if they are over it, and a wall if they are not. The ball
    // that keeps them out of walls would hold them just clear of it.
    const roof = this.solids.topNear(x, z, 0.01);
    return roof < y - BUMP.closest + 0.1 ? Math.max(floor, roof) : floor;
  }

  /** Begin, or stop, being looked at. */
  dress(on: boolean): void {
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

  update(dt: number): void {
    const {dressing, from} = this;
    from.copy(this.was);
    this.dressed +=
      ((dressing ? 1 : 0) - this.dressed) *
      (1 - Math.exp(-FOLLOW.dressRate * dt));
    // A hand on the stick, or a drag, takes the camera back.
    if (
      this.swoop &&
      (Math.hypot(this.stick.x, this.stick.y) > 0.2 || this.lift !== 0)
    ) {
      this.swoop = null;
    }
    if (this.stepSwoop(dt)) {
      this.standing = false;
      this.diving = false;
      this.sinking = 0;
      this.knelt = this.launched = Infinity;
      this.letGo();
      this.was.copy(this.position);
      this.place(dt);
      return;
    }
    this.roll *= Math.exp(-4 * dt);
    const keys = this.held;
    const lift = dressing
      ? 0
      : this.lift +
        (keys.has("e") || keys.has(" ") ? 1 : 0) -
        (keys.has("q") ? 1 : 0);
    const {doing} = this;
    this.knelt =
      lift < 0 && this.standing && doing.way === "foot" ? 0 : this.knelt + dt;
    if (lift > 0) {
      if (this.standing && this.knelt < LAUNCH.within) {
        this.launch();
      }
      this.standing = false;
      doing.landed = this.knelt = Infinity;
    }
    this.launched += dt;
    if (
      this.launched > LAUNCH.lasts ||
      lift < 0 ||
      (lift === 0 && this.launched > LAUNCH.tap)
    ) {
      this.launched = Infinity;
    }
    doing.ready = this.standing && this.knelt < LAUNCH.waits;
    this.sinking = lift < 0 && !this.standing ? this.sinking + dt : 0;
    this.shake(dt);
    const flatOut =
      this.standing &&
      doing.way === "foot" &&
      this.footing.track(this.position.x, this.position.z);
    doing.sprint +=
      ((flatOut ? 1 : 0) - doing.sprint) *
      (1 - Math.exp(-PERSON.sprintUp * dt));
    this.diving =
      this.sinking > DIVE.held &&
      (this.diving ||
        this.position.y - FLY.eyeHeight - this.floor() > DIVE.from);
    // Down on one knee, they stay there until it is over.
    const stuck = this.standing && (doing.landed < DIVE.stuck || doing.ready);
    const speed = !this.standing
      ? this.speed()
      : this.doing.way === "swim"
        ? PERSON.swim
        : THREE.MathUtils.lerp(PERSON.run, PERSON.sprint, doing.sprint);
    // The stick's y is positive downward: pulling it back is backwards.
    const fwd = dressing || stuck ? 0 : -this.stick.y;
    const side = dressing || stuck ? 0 : this.stick.x;
    this.swing(fwd, side, dt);
    const sin = Math.sin(this.yaw - this.swung);
    const cos = Math.cos(this.yaw - this.swung);
    const want = new THREE.Vector3(
      (-sin * fwd + cos * side) * speed,
      this.standing ? 0 : lift * FLY.climb * (speed / FLY.speed),
      (-cos * fwd - sin * side) * speed,
    );
    const down = this.velocity.y;
    this.velocity.lerp(want, 1 - Math.exp(-FLY.response * dt));
    if (this.diving) {
      this.velocity.y = Math.max(
        -DIVE.most,
        Math.min(this.velocity.y, down - DIVE.faster * dt),
      );
    }
    if (this.launched < Infinity) {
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
    // What a pinch or a wheel has done since the last time, and then the stick.
    const by = this.position.clone().sub(this.was);
    this.position.copy(this.was);
    if (by.lengthSq() > 0) {
      if (by.y > 0.01) {
        this.standing = false;
      }
      this.glider.move(this.position, by, this.radius(), false, 0);
    }
    by.copy(this.velocity).multiplyScalar(dt);
    if (this.standing) {
      by.y = 0;
    }
    this.glider.move(this.position, by, this.radius(), true, dt);

    this.place(dt);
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
    const moving = velocity.x * velocity.x + velocity.z * velocity.z > 0.09;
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

  /** Stand them on whatever is under them, or let them fall to it, and put
   *  the camera behind them. */
  private place(dt: number): void {
    const {position, doing} = this;
    const floor = this.floor() + FLY.eyeHeight;
    if (this.standing) {
      this.falling += PERSON.gravity * dt;
      const drop = position.y - floor;
      if (drop > PERSON.hug) {
        position.y = Math.max(floor, position.y - this.falling * dt);
      } else {
        position.y = floor;
      }
    }
    position.y = THREE.MathUtils.clamp(position.y, floor, FLY.ceiling);
    doing.landed += dt;
    this.wet += dt;
    if (position.y <= floor && !this.swoop && this.lift <= 0) {
      if (!this.standing) {
        this.touchDown(floor);
      }
      this.standing = true;
    }
    if (position.y <= floor) {
      this.falling = 0;
    }
    this.was.copy(position);

    const size = this.size();
    doing.size = size;
    doing.feet.copy(position);
    // What is drawn bigger is drawn bigger from the eyes down.
    doing.feet.y -= FLY.eyeHeight * size;
    // Falling any distance looks like flying: only right by it is it a floor.
    doing.way =
      !this.standing || position.y > floor + 1
        ? "air"
        : floor - FLY.eyeHeight <= PERSON.floats + 0.12
          ? "swim"
          : "foot";
    if (dt > 0) {
      // As they really went, or legs would run on the spot against a wall.
      doing.velocity.copy(position).sub(this.from).divideScalar(dt);
    }
    const {velocity} = doing;
    const fast = this.diving ? -this.velocity.y : 0;
    doing.dive +=
      ((this.diving ? 1 : 0) - doing.dive) * (1 - Math.exp(-5 * dt));
    doing.launch +=
      ((this.launched < Infinity ? 1 : 0) - doing.launch) *
      (1 - Math.exp(-(this.launched < Infinity ? 14 : 3) * dt));
    if (this.diving && doing.way === "air") {
      // Time to get their feet under them, or not yet.
      const left = (position.y - floor) / Math.max(1, fast);
      const wet = floor - FLY.eyeHeight <= PERSON.floats + 0.12;
      doing.landed = left < DIVE.ready && !wet ? -left : Infinity;
    } else if (doing.landed < 0) {
      doing.landed = Infinity;
    }
    if (this.wet < DIVE.under) {
      doing.feet.y -= DIVE.plunge * Math.sin((Math.PI * this.wet) / DIVE.under);
    }
    if (this.dressing) {
      doing.yaw = this.yaw + Math.PI + this.spin;
    } else if (velocity.x * velocity.x + velocity.z * velocity.z > 0.09) {
      doing.yaw = Math.atan2(-velocity.x, -velocity.z);
    }
    this.follow(dt, size);
  }

  /** The ground feels it, if they stay down on one knee. */
  private shake(dt: number): void {
    const {tremor} = this.doing;
    if (this.knelt > 0) {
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

  /** Up off one knee, and gone. */
  private launch(): void {
    this.launched = 0;
    const {x, y, z} = this.position;
    const feet = y - FLY.eyeHeight;
    this.onBang(
      {
        at: new THREE.Vector3(x, feet, z),
        on: this.footing.underfoot(x, z, feet),
        power: LAUNCH.power * (1 + TREMOR.bang * this.doing.tremor.power),
      },
      true,
    );
  }

  /** The end of a fall: with a bang, if it was a fast one. */
  private touchDown(floor: number): void {
    const fast = -this.velocity.y;
    this.sinking = 0;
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
      this.wet = 0;
    } else {
      this.doing.landed = 0;
    }
    this.onBang(
      {
        at: new THREE.Vector3(x, wet ? 0 : y, z),
        on: wet ? "water" : this.footing.underfoot(x, z, y),
        power:
          0.7 + 0.6 * THREE.MathUtils.smoothstep(fast, DIVE.gentle, DIVE.hard),
      },
      false,
    );
  }

  /** Puts the camera behind them, or as far behind as there is room for. */
  private follow(dt: number, size: number): void {
    const {position, camera, solids} = this;
    const k = this.dressed * this.dressed * (3 - 2 * this.dressed);
    const {dress} = FOLLOW;
    const tall = window.innerHeight > window.innerWidth;
    const mix = THREE.MathUtils.lerp;
    // Over the top of them in a dive, to see where they are going.
    this.overhead +=
      ((this.diving ? 1 : 0) - this.overhead) *
      (1 - Math.exp(-(this.diving ? DIVE.over : DIVE.back) * dt));
    const over = this.overhead * this.overhead * (3 - 2 * this.overhead);
    const up = this.doing.launch;
    const pitch = mix(
      mix(
        this.pitch + LAUNCH.pitch * up,
        Math.min(this.pitch, DIVE.pitch),
        over,
      ),
      dress.pitch,
      k,
    );
    const back =
      mix(FOLLOW.back, tall ? dress.backTall : dress.back, k) *
      size *
      mix(1, DIVE.off, over) *
      mix(1, LAUNCH.off, up);
    const hurry = THREE.MathUtils.smoothstep(
      -this.velocity.y,
      DIVE.gentle,
      DIVE.most,
    );
    camera.fov = VIEW.fov + DIVE.wider * over * hurry + LAUNCH.wider * up;
    // Nothing is jolted by a kerb, but a long way is not made up slowly.
    const behind = position.y - this.eased;
    this.eased =
      this.standing && Math.abs(behind) < 4
        ? this.eased + behind * (1 - Math.exp(-FOLLOW.smooth * dt))
        : position.y;
    const cos = Math.cos(pitch);
    const dx = Math.sin(this.yaw) * cos;
    const dy = -Math.sin(pitch);
    const dz = Math.cos(this.yaw) * cos;
    // They are looked at in the middle and not over the top of their head.
    const y = this.eased + (mix(FOLLOW.up, -0.75, k) - LAUNCH.lag * up) * size;
    const at = camera.position;
    const lowest = (): number =>
      Math.max(0, this.groundAt(at.x, at.z), this.footing.deck(at.x, at.z, y)) +
      FOLLOW.floor;
    // Back from them a little at a time, until there is something there.
    const steps = 16;
    let room = 0;
    for (let n = 1; n <= steps; n++) {
      const far = (back * n) / steps;
      at.set(position.x + dx * far, y + dy * far, position.z + dz * far);
      at.y = Math.max(at.y, lowest());
      if (!solids.free(at, FOLLOW.clear)) {
        break;
      }
      room = n / steps;
    }
    this.reach =
      room < this.reach
        ? room
        : Math.min(room, this.reach + (FOLLOW.out * dt) / FOLLOW.back);
    const far = back * this.reach;
    at.set(position.x + dx * far, y + dy * far, position.z + dz * far);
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
  }

  private speed(): number {
    const above =
      this.position.y -
      Math.max(0, this.groundAt(this.position.x, this.position.z));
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

  private onDown = (e: PointerEvent): void => {
    if (this.dressing) {
      if (this.fingers.size === 0) {
        this.fingers.set(e.pointerId, {x: e.clientX, y: e.clientY});
      }
      return;
    }
    if (this.swoop) {
      // A press during a flight means stop here. It is not also the first
      // half of a double tap, or a quick second one would set off again.
      this.swoop = null;
      this.velocity.set(0, 0, 0);
      this.lastTap = null;
      this.stopping = e.pointerId;
    }
    const sticks = this.stick.inZone(e.clientX, e.clientY);
    // A mouse has no thumb on the stick: it can double-click anywhere.
    if (
      this.stopping !== e.pointerId &&
      (!sticks || e.pointerType === "mouse")
    ) {
      this.pressed = {id: e.pointerId, x: e.clientX, y: e.clientY};
    }
    if (sticks || this.fingers.size >= 2) {
      return;
    }
    this.fingers.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (this.fingers.size === 2) {
      const [a, b] = [...this.fingers.values()];
      this.pinch = this.startPinch((a.x + b.x) / 2, (a.y + b.y) / 2);
      // Neither of them is a tap now.
      this.pressed = this.lastTap = null;
    }
  };

  private apart(): number {
    const [a, b] = [...this.fingers.values()];
    return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y));
  }

  private startPinch(x: number, y: number): {ray: THREE.Vector3; far: number} {
    const ray = this.rayAt(x, y);
    const far = this.groundAlong(ray) ?? FLY.pinchFurthest;
    return {
      ray,
      far: THREE.MathUtils.clamp(far, FLY.pinchNearest, FLY.pinchFurthest),
    };
  }

  /** Go towards what is being pinched until it looks `by` times as big. */
  private zoom(by: number): void {
    if (!this.pinch) {
      return;
    }
    const {ray, far} = this.pinch;
    const next = Math.max(FLY.pinchNearest, far / by);
    this.position.addScaledVector(ray, far - next);
    this.pinch.far = next;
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
    if (this.pinch) {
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
      -1.45,
      1.2,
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
    this.grabbed ??= this.startPinch(from.x, from.y).far;
    const tall = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const metres = (this.grabbed * tall) / window.innerHeight;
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
    if (this.fingers.delete(e.pointerId)) {
      // Whichever is left goes back to turning the head.
      this.pinch = null;
    }
    if (e.pointerId === this.stopping) {
      this.stopping = null;
    }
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
      this.flyToScreen(e.clientX, e.clientY);
    } else {
      this.lastTap = {x: e.clientX, y: e.clientY, t: e.timeStamp};
    }
  };

  /** The way out from the eye through a spot on the glass. */
  private rayAt(clientX: number, clientY: number): THREE.Vector3 {
    return new THREE.Vector3(
      (clientX / window.innerWidth) * 2 - 1,
      1 - (clientY / window.innerHeight) * 2,
      0.5,
    )
      .unproject(this.camera)
      .sub(this.camera.position)
      .normalize();
  }

  /** The top of whatever is at a spot: a roof, the ground or the sea. */
  private surfaceAt(x: number, z: number): number {
    return Math.max(0, this.groundAt(x, z), this.solids.topNear(x, z, 0.01));
  }

  /** How far off the ground or a roof is that way, or null for the sky. */
  private groundAlong(ray: THREE.Vector3): number | null {
    // Walk out along the line of sight to where it goes into the ground,
    // or the sea. Longer steps further out, where a miss matters less.
    const eye = this.camera.position;
    const at = eye.clone();
    for (let far = 2; far < 9000; far += Math.max(1.5, far * 0.02)) {
      at.copy(eye).addScaledVector(ray, far);
      if (at.y <= this.surfaceAt(at.x, at.z)) {
        return far;
      }
    }
    return null;
  }

  /** Fly to whatever ground is under a spot on the glass. */
  private flyToScreen(clientX: number, clientY: number): void {
    const ray = this.rayAt(clientX, clientY);
    const far = this.groundAlong(ray);
    if (far === null) {
      return;
    }
    const at = this.camera.position.clone().addScaledVector(ray, far);
    this.flyTo(at);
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

  /** Swoop to a place: up and round in an arc, and down to look at it. */
  flyTo(target: THREE.Vector3): void {
    const from = this.position.clone();
    const dx = target.x - from.x;
    const dz = target.z - from.z;
    const dist = Math.hypot(dx, dz) || 1;
    const back = THREE.MathUtils.clamp(
      dist * FLY.swoopStandOff,
      FLY.swoopNearest,
      FLY.swoopFurthest,
    );
    const to = new THREE.Vector3(
      target.x - (dx / dist) * back,
      target.y + back * FLY.swoopLookDown,
      target.z - (dz / dist) * back,
    );
    to.y = Math.max(to.y, this.solids.topNear(to.x, to.z, 3) + BUMP.over + 1);
    // Swing out to whichever side the camera is already turned towards.
    const facing = Math.atan2(-dx, -dz);
    const turn = Math.atan2(
      Math.sin(facing - this.yaw),
      Math.cos(facing - this.yaw),
    );
    this.swoop = {
      from,
      to,
      target: target.clone(),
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
  private stepSwoop(dt: number): boolean {
    const s = this.swoop;
    if (!s) {
      return false;
    }
    if (s.lifted < 1) {
      // Beside a house it goes straight up first, and on from over the eaves.
      s.lifted = Math.min(1, s.lifted + dt / BUMP.liftSeconds);
    } else {
      s.t = Math.min(1, s.t + dt / s.seconds);
    }
    this.along(s, s.t, this.position);
    const part = s.t * (s.over.length - 1);
    const i = Math.min(s.over.length - 2, Math.floor(part));
    const over = s.over[i] + (s.over[i + 1] - s.over[i]) * (part - i);
    this.position.y += over * THREE.MathUtils.smoothstep(s.lifted, 0, 1);
    // The head turns to the place early, and stays on it all the way in.
    const lx = s.target.x - this.position.x;
    const ly = s.target.y - this.position.y;
    const lz = s.target.z - this.position.z;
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
    }
    return true;
  }
}
