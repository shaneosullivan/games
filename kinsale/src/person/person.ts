import * as THREE from "three";
import {
  BIKES,
  BENCH,
  CAPE,
  CLIMB,
  CUDDLE,
  DIVE,
  DOGS,
  DRIP,
  GARDEN_SWING,
  KART,
  PERSON,
  RALLY,
  SKID,
  TOSS,
  SAILING,
} from "../config";
import {dress} from "../render/lit";
import {BONES, Body, bodyOf} from "./body";
import {Blowing, Cape, claspOf, legAt} from "./cape";
import {Curtain, HEAD_SCALE, clearOf, innerSide, rootOf} from "./hang";
import {Gloves} from "./gloves";
import {hatOf} from "./hats";
import {drawFace, hairOf, headBits, headShape} from "./head";
import {
  BODIES,
  BOTTOMS,
  CLOTHES,
  EXTRAS,
  HEIGHTS,
  Kit,
  Look,
  SKINS,
  bodiless,
} from "./look";
import {reach} from "./reach";
import {cutDown, finest, paint} from "./shapes";
import type {Seat} from "../world/seats";
import type {Mount} from "../horses/herd";

/** What they are up to, for `update`. */
export interface Doing {
  /** Where their feet are, and how much bigger than life to draw them. */
  feet: THREE.Vector3;
  size: number;
  way: "foot" | "swim" | "air" | "climb";
  /** Metres a second, as they really went. */
  velocity: THREE.Vector3;
  /** The way they face, as the camera's yaw is measured. */
  yaw: number;
  /** How much of a dive they are in, from 0 to 1. */
  dive: number;
  /** The same for what they are riding, if it has wings. */
  stoop: number;
  /** Running along a wall, it has gone over on to its side: 1 with the wall on
   *  its right, -1 on its left. */
  wall: number;
  /** And of going straight up: see WINGS.soar. */
  soar: number;
  /** Seconds since they came down out of one on to their feet, or less than
   *  nothing if they are just about to. */
  landed: number;
  /** Down on one knee, about to go up; and how much of a launch it is once
   *  they have, from 0 to 1. */
  ready: boolean;
  launch: number;
  /** How much of a jump over a wall they are in, from 0 to 1. */
  hop: number;
  /** How much of a sprint they are running at, from 0 to 1. */
  sprint: number;
  /** How far that has built up to the fastest they go, from 0 to 1. */
  pace: number;
  /** Their heels are dug in and they are sliding to a stop. */
  skid: boolean;
  /** How much they are skimming the water, and how far they are tucked up into
   *  a ball, each from 0 to 1. */
  skim: number;
  /** How nearly flat out the horse under them is going through the water. */
  surge: number;
  tuck: number;
  /** How much they are stirring up the water they swim in, the longer that
   *  down is held, from 0 to 1. */
  stir: number;
  /** How much of a dive head first they are in, out of the water and back into
   *  it, from 0 to 1; how far over that has them, radians; and how bent they
   *  are. */
  header: {much: number; over: number; bent: number};
  /** How far their legs have swung out in front as they stop in the air: 1 is
   *  all the way, and less than nothing is on the way back. */
  brake: number;
  /** Metres they have climbed, for their hands and feet to go by; how much
   *  of a slide down a roof they are in, from 0 to 1; and whether they are
   *  falling, where they might have flown. */
  climbed: number;
  slip: number;
  /** How steep that is, radians. */
  slope: number;
  falls: boolean;
  /** Sat down cross-legged with the cat on their lap. */
  cuddle: boolean;
  /** Down on one knee, petting a dog. */
  pets: boolean;
  /** At the wheel of a boat: how far over it is, from -1 to 1, and how high
   *  the middle of it is above their feet, metres. */
  helm?: {over: number; high: number};
  /** The bench they are sat on, and just where on it. */
  bench: Seat | null;
  /** What that is doing to the ground, the longer they wait. */
  tremor: Tremor;
}

/** Where the ground is shaking, how much it goes up for each metre east and
 *  south, what is loose on it, and how much it shakes, from 0 to 1. */
export interface Tremor {
  at: THREE.Vector3;
  lean: THREE.Vector2;
  on: "dust" | "grass";
  power: number;
}

/** The end of a dive: where, on what, and how hard, from 0 to 1 and a bit. */
export interface Landing {
  at: THREE.Vector3;
  on: "dust" | "grass" | "water";
  power: number;
}

/**
 * How somebody holds themselves: the angle of every joint. Turning about x by
 * less than nothing swings a hanging arm or leg forward; about z by more than
 * nothing swings it out to their left.
 */
const JOINTS = [
  // How far over the whole of them leans, forward and to the side, and how
  // far their hips are above where they would be standing up straight.
  "lean",
  "roll",
  "rise",
  "spine",
  "twist",
  "headX",
  "headY",
  "armLx",
  "armLz",
  "elbowL",
  "armRx",
  "armRz",
  "elbowR",
  "thighL",
  "kneeL",
  "footL",
  "thighR",
  "kneeR",
  "footR",
  "legsZ",
] as const;
type Joint = (typeof JOINTS)[number];
type Pose = Record<Joint, number>;

const still = (): Pose =>
  Object.fromEntries(JOINTS.map(j => [j, 0])) as unknown as Pose;

const spare = new THREE.Vector3();
const sway = new THREE.Quaternion();
const target = new THREE.Vector3();
const was = new THREE.Quaternion();
const spareTurn = new THREE.Quaternion();
const faces = new THREE.Vector3();
/** They are made facing the other way from whatever they sit in. */
const HALF_TURN = new THREE.Quaternion(0, 1, 0, 0);

const air: Blowing = {
  down: new THREE.Vector3(),
  wind: new THREE.Vector3(),
  floor: null,
  behind: 0,
  legs: [],
};

/** What they lean over about, above their feet: the middle of them. */
const MIDDLE = 0.95;

/**
 * The person you are: they stand, walk and run on the ground, swim in the
 * harbour, and fly anywhere else.
 *
 * No skeleton and no recorded movements. They are a dozen solid pieces on
 * joints, and every way of holding themselves is a few sums on the time and on
 * how far they have gone; what is drawn is always on its way to the latest of
 * those, so that one turns into another by itself.
 */
export class Person {
  readonly group = new THREE.Group();
  /** There is nobody there to be seen, by choice: nothing of them is made,
   *  moved or drawn. */
  bare = false;
  private readonly cloth: THREE.MeshStandardMaterial;
  private readonly face: THREE.MeshStandardMaterial;
  private readonly canvas = document.createElement("canvas");
  private readonly picture: THREE.CanvasTexture;

  private readonly tilt = new THREE.Group();
  private readonly hips = new THREE.Group();
  private readonly chest = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly arms: Array<THREE.Group> = [];
  private readonly elbows: Array<THREE.Group> = [];
  private readonly thighs: Array<THREE.Group> = [];
  private readonly knees: Array<THREE.Group> = [];
  private readonly feet: Array<THREE.Group> = [];
  private tails: Array<{
    joint: THREE.Group;
    lean: number;
    at: THREE.Vector3;
    inner: ReturnType<typeof innerSide>;
  }> = [];
  private curtain: Curtain | null = null;
  private cape: {cloth: Cape; mesh: THREE.Mesh} | null = null;

  private readonly pose = still();
  private readonly want = still();
  private height = 1;
  /** The tallest that what they are driving, or last drove, has room for. */
  private fits = Infinity;
  private yaw = 0;
  /** How far over they are for the turn they are in, radians. */
  private bank = 0;
  private time = 0;
  /** How far through a stride they are, or a stroke, in radians. */
  /** How far they are down into a skid, 0 to 1. */
  private slide = 0;
  /** How far down they have sat to slide down something, 0..1. */
  private sat = 0;
  /** And how far to sit cross-legged. */
  private crossed = 0;
  /** And how far down they are on one knee, to a dog; and set from outside, a
   *  spot on it, by how far along a stroke their hand is. */
  private knelt = 0;
  stroked: ((share: number, out: THREE.Vector3) => THREE.Vector3) | null = null;
  /** How far they are down on a bench, from 0 to 1, and which. */
  private benched = 0;
  private bench: Seat | null = null;
  private stride = 0;
  private speed = 0;
  /** How far back their hair is blown, and how fast that is changing. */
  private blown = 0;
  private blowing = 0;
  private blink = 2;
  /** How far up on a horse they are, 0 to 1, and where they sit on it. */
  private astride = 0;
  private readonly seat = new THREE.Vector3();
  /** How high their hips are over where they stand. */
  private high: number = BONES.hip;
  /** The helmet, on its way down on to their head from 0 to 1; what is under
   *  it and would come through; and what colour it is. */
  private hat: THREE.Object3D | null = null;
  private hatted = 0;
  private hair: Array<THREE.Object3D> = [];
  private topColour = 0xffffff;
  /** What is on their hands when they are looked out of. */
  readonly gloves = new Gloves();
  private gloved = false;
  private outOf = false;
  /** What they have on for riding, if anything; its hat, on its way down on to
   *  their head from 0 to 1; and whether it is all coming off. */
  private kit: Kit | null = null;
  private lid: THREE.Object3D | null = null;
  private lidded = 0;
  private changing = false;
  private look: Look;
  private near = false;
  /** In the kart, or on the way out of it. */
  private driving = false;
  /** And whether that is a bicycle. */
  private pedals = false;

  constructor(look: Look) {
    this.look = look;
    const own = {NO_FIGURE: ""};
    this.cloth = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
    });
    this.cloth.defines = own;
    dress(this.cloth);
    this.picture = new THREE.CanvasTexture(this.canvas);
    this.picture.colorSpace = THREE.SRGBColorSpace;
    this.picture.anisotropy = 4;
    this.picture.repeat.set(1, 1);
    this.face = new THREE.MeshStandardMaterial({
      map: this.picture,
      roughness: 0.62,
    });
    this.face.defines = own;
    dress(this.face);

    // The joints: legs on the hips, and everything else on the chest.
    this.group.add(this.tilt);
    this.tilt.position.y = MIDDLE;
    this.tilt.add(this.hips);
    // Over to one side last, about the way they are going. The other way round,
    // somebody lying flat to fly only pointed off to the side.
    this.tilt.rotation.order = "ZXY";
    this.hips.add(this.chest);
    this.chest.add(this.head);
    this.head.position.y = BONES.head;
    // A little bigger than it was made, which is what makes a cartoon of them.
    this.head.scale.setScalar(HEAD_SCALE);
    for (const s of [1, -1]) {
      const joint = (on: THREE.Group, x: number, y: number): THREE.Group => {
        const g = new THREE.Group();
        g.position.set(x, y, 0);
        on.add(g);
        return g;
      };
      const arm = joint(this.chest, s * BONES.shoulders, BONES.chest);
      this.arms.push(arm);
      this.elbows.push(joint(arm, 0, -BONES.upperArm));
      const thigh = joint(this.hips, s * BONES.hips, 0);
      const knee = joint(thigh, 0, -BONES.thigh);
      this.thighs.push(thigh);
      this.knees.push(knee);
      this.feet.push(joint(knee, 0, -BONES.shin));
    }
    this.wear(look);
  }

  /** Whether they are being looked at from right in front, as they dress. Then
   *  they are made as finely as can be, even where the rest of the time they
   *  are not: the edges of a stripe are ragged on a coarse one. */
  closeUp(on: boolean): void {
    if (on !== this.near && cutDown()) {
      this.near = on;
      this.wear(this.look);
    }
  }

  /** Makes them over. Quick enough to be done at every press of a button. */
  wear(look: Look): void {
    this.look = look;
    this.lid = null;
    this.group.traverse(o => {
      if (o instanceof THREE.Mesh) {
        (o.geometry as THREE.BufferGeometry).dispose();
      }
    });
    const parts = [
      this.hips,
      this.chest,
      this.head,
      ...this.arms,
      ...this.elbows,
      ...this.thighs,
      ...this.knees,
      ...this.feet,
    ];
    for (const p of parts) {
      p.remove(...p.children.filter(c => c instanceof THREE.Mesh));
    }
    this.head.remove(...this.tails.map(t => t.joint));
    this.bare = bodiless(look);
    if (this.bare) {
      // Taken out of the town and not only hidden, or every joint of them
      // would still be placed again for every picture.
      this.group.remove(this.tilt);
      this.curtain = this.cape = null;
      this.tails = [];
      this.hair = [];
      // Or they would come back half way off a horse.
      this.astride = this.hatted = 0;
      return;
    }
    this.group.add(this.tilt);
    finest(this.near);
    this.topColour = CLOTHES[look.top];
    this.paintHat();

    const put = (
      on: THREE.Group,
      shape: THREE.BufferGeometry,
      material: THREE.Material = this.cloth,
    ): void => {
      const mesh = new THREE.Mesh(shape, material);
      mesh.receiveShadow = true;
      on.add(mesh);
    };
    const body: Body = bodyOf(look, this.kit);
    const broader = BODIES[look.body] === "Male" ? BONES.broader : 0;
    this.arms.forEach((arm, n) => {
      arm.position.x = (n ? -1 : 1) * (BONES.shoulders + broader);
    });
    put(this.hips, body.pelvis);
    put(this.chest, body.torso);
    for (const n of [0, 1]) {
      put(this.arms[n], body.upperArm[n]);
      put(this.elbows[n], body.forearm[n]);
      put(this.thighs[n], body.thigh[n]);
      put(this.knees[n], body.shin);
      put(this.feet[n], body.foot);
    }
    this.cape = null;
    if (EXTRAS[look.extra] === "Cape") {
      const cloth = new Cape(look, BOTTOMS[look.bottoms] === "Skirt");
      const mesh = new THREE.Mesh(cloth.shape, this.cloth);
      mesh.receiveShadow = true;
      // It is never twice the same shape, to be measured.
      mesh.frustumCulled = false;
      this.chest.add(mesh);
      this.cape = {cloth, mesh};
      put(this.chest, claspOf(look));
    }
    this.gloves.show(body.wear);
    drawFace(this.canvas, look);
    this.picture.needsUpdate = true;
    put(this.head, headShape(), this.face);
    put(this.head, headBits(paint(SKINS[look.skin])));
    const hat = this.kit && hatOf(this.kit, look);
    const hair = hairOf(look, hat?.edge);
    const bald = this.head.children.length;
    if (hair.cap) {
      put(this.head, hair.cap);
    }
    this.curtain = hair.curtain && new Curtain(hair.curtain);
    if (hair.curtain) {
      put(this.head, hair.curtain);
    }
    this.tails = hair.tails.map(({at, lean, shape}) => {
      const joint = new THREE.Group();
      joint.position.copy(at);
      this.head.add(joint);
      put(joint, shape);
      return {joint, lean, at, inner: innerSide(shape)};
    });
    this.hair = this.head.children.slice(bald);
    if (hat) {
      put(this.head, hat.shape);
      this.lid = this.head.children[this.head.children.length - 1];
      this.setLid();
    }
    this.height = PERSON.heights[look.height] ?? 1;
    if (!HEIGHTS[look.height]) {
      this.height = 1;
    }
    finest(false);
  }

  /** What was chosen for them, whatever they have on over it. */
  get wears(): Look {
    return this.look;
  }

  /** And what that is: see `dressFor`. */
  get wornOver(): Kit | null {
    return this.changing ? null : this.kit;
  }

  /** Puts on what there is to wear for riding, or takes it off again: at once,
   *  or with the hat coming down on to their head. */
  dressFor(kit: Kit | null, atOnce = false): void {
    const off = kit === null && !atOnce && !this.bare;
    if (off || kit === this.kit) {
      // It is all taken off when the hat is: see `wearLid`.
      this.changing = off && this.kit !== null;
      return;
    }
    this.changing = false;
    this.kit = kit;
    this.lidded = atOnce ? 1 : 0;
    this.wear(this.look);
  }

  private wearLid(dt: number): void {
    if (!this.lid) {
      return;
    }
    const by = (this.changing ? -dt : dt) / KART.helmet;
    this.lidded = THREE.MathUtils.clamp(this.lidded + by, 0, 1);
    if (this.changing && this.lidded === 0) {
      this.dressFor(null, true);
      return;
    }
    this.setLid();
  }

  private setLid(): void {
    if (this.lid) {
      const k = THREE.MathUtils.smoothstep(this.lidded, 0, 1);
      this.lid.visible = k > 0;
      this.lid.position.y = (1 - k) * 0.42;
      this.lid.scale.setScalar(0.7 + 0.3 * k);
    }
  }

  /** Something to put on their head whenever they get into the kart. The part
   *  of it called "shell" is made the colour of their top. */
  giveHat(hat: THREE.Object3D): void {
    this.hat = hat;
    hat.visible = false;
    this.head.add(hat);
    this.paintHat();
  }

  private paintHat(): void {
    this.hat?.traverse(o => {
      if (o instanceof THREE.Mesh) {
        const m = o.material as THREE.MeshStandardMaterial;
        if (m.name === "shell") {
          m.color.set(this.topColour);
        }
      }
    });
  }

  /** Whether they are being looked out of, and not at: with no head in the
   *  way, and gloves on. */
  set inside(on: boolean) {
    // Those are for the rally cars. On a bicycle it is their own two hands.
    this.gloved = on && this.gloves.ready && !this.bare && !this.pedals;
    this.gloves.wear(this.gloved);
    this.inFront(!on);
    for (const {children} of [...this.arms, ...this.elbows]) {
      for (const own of children) {
        if (own instanceof THREE.Mesh) {
          own.visible = !this.gloved;
        }
      }
    }
  }

  /** What is in the way of looking out of them: their head, and on a bicycle
   *  the front of them too. Their shadow has all of it. */
  inFront(shown: boolean): void {
    this.head.visible = shown;
    this.outOf = !shown;
    for (const o of this.chest.children) {
      if (o instanceof THREE.Mesh && o !== this.cape?.mesh) {
        o.visible = shown || !this.pedals;
      }
    }
    if (this.cape && this.pedals) {
      this.cape.mesh.visible = shown;
    }
  }

  /** Where they look out from, in the world, as they are now. */
  eyes(out: THREE.Vector3): THREE.Vector3 {
    const [up, on] = BIKES.eyes.at;
    this.head.updateWorldMatrix(true, false);
    return this.head.localToWorld(out.set(0, up, on));
  }

  /** What they put on to be looked out of. */
  loadGloves(): Promise<void> {
    return this.gloves.load(this.arms, this.elbows);
  }

  /** On it goes, or off, with what is under it out of the way. */
  private wearHat(on: boolean, dt: number): void {
    const {hat} = this;
    if (!hat) {
      return;
    }
    this.hatted = THREE.MathUtils.clamp(
      this.hatted + (on ? dt : -dt) / KART.helmet,
      0,
      1,
    );
    const k = THREE.MathUtils.smoothstep(this.hatted, 0, 1);
    hat.visible = k > 0;
    hat.position.set(0, (1 - k) * 0.42, 0);
    hat.scale.setScalar(0.7 + 0.3 * k);
    for (const o of this.hair) {
      o.visible = k < 0.55;
    }
  }

  update(doing: Doing, dt: number, mount: Mount | null = null): void {
    this.move(doing, dt, mount);
    if (this.cape) {
      this.blow(this.cape, doing, dt, mount);
    }
  }

  /** Once they are where they are going to be, whatever that is. */
  private blow(
    {cloth, mesh}: NonNullable<Person["cape"]>,
    doing: Doing,
    dt: number,
    mount: Mount | null,
  ): void {
    // Sat in something with a back to the seat there is no room for it.
    mesh.visible = !(this.driving && this.astride > 0.3) || !!this.pedals;
    if (!mesh.visible) {
      return;
    }
    const {chest, pose} = this;
    chest.updateWorldMatrix(true, false);
    chest.getWorldQuaternion(spareTurn).invert();
    const {down, wind} = air;
    const wet = doing.way === "swim" && !mount;
    down.set(0, wet ? -0.25 : -1, 0).applyQuaternion(spareTurn);
    wind.copy(doing.velocity).negate().applyQuaternion(spareTurn);
    const {thighL, kneeL, thighR, kneeR, spine} = pose;
    air.legs = [legAt(thighL, kneeL, spine), legAt(thighR, kneeR, spine)];
    air.behind = 2;
    air.floor = null;
    if (mount) {
      air.floor = this.pedals ? CAPE.on.bike : CAPE.on.horse;
    } else if (this.benched > 0.4) {
      air.floor = CAPE.on.bench;
      air.behind = CAPE.on.room;
    } else if (doing.way === "foot") {
      air.floor = 0.03 - this.high;
    }
    cloth.update(air, dt);
  }

  private move(doing: Doing, dt: number, mount: Mount | null): void {
    if (this.bare) {
      // For the shadow of whatever they are on, which is drawn about this.
      this.group.position.copy(doing.feet);
      return;
    }
    this.time += dt;
    const {velocity, way, size} = doing;
    const level = Math.sqrt(velocity.x * velocity.x + velocity.z * velocity.z);
    this.speed += (level - this.speed) * (1 - Math.exp(-10 * dt));
    const turn = Math.atan2(
      Math.sin(doing.yaw - this.yaw),
      Math.cos(doing.yaw - this.yaw),
    );
    const turned = turn * (1 - Math.exp(-PERSON.turn * dt));
    this.yaw += turned;
    if (doing.bench?.exact) {
      // Something else is turning them, and may be quicker than they are.
      this.yaw = doing.yaw;
    }
    // Into the turn, as far as they are quick and it is tight. It comes and
    // goes slower than the turn does, or they would flick from side to side.
    const {each, most, ease, from, full} = PERSON.bank;
    const lean = dt > 0 && way === "air" ? (-turned / dt) * each : 0;
    this.bank +=
      (THREE.MathUtils.clamp(lean, -most, most) *
        THREE.MathUtils.smoothstep(level, from, full) -
        this.bank) *
      (1 - Math.exp(-ease * dt));

    const w = this.want;
    for (const j of JOINTS) {
      w[j] = 0;
    }
    // On their way into it, or still down on one knee.
    const down = doing.landed < DIVE.kneel;
    this.slide +=
      ((doing.skid ? 1 : 0) - this.slide) *
      (1 - Math.exp(-(doing.skid ? SKID.into : SKID.out) * dt));
    const riding = mount !== null;
    const sits = doing.cuddle && !riding && way === "foot";
    this.crossed = THREE.MathUtils.clamp(
      this.crossed + (sits ? dt : -dt) / CUDDLE.sits,
      0,
      1,
    );
    this.knelt = THREE.MathUtils.clamp(
      this.knelt +
        (doing.pets && !riding && way === "foot" ? dt : -dt) / DOGS.pets.kneels,
      0,
      1,
    );
    this.bench = doing.bench ?? this.bench;
    this.benched = THREE.MathUtils.clamp(
      this.benched +
        (doing.bench && !riding && way === "foot" ? dt : -dt) / BENCH.sits,
      0,
      1,
    );
    const kneeling = (down || doing.ready) && way !== "swim" && !riding;
    if (mount) {
      this.driving = mount.kart !== undefined;
      this.pedals = mount.kart?.fit.bike !== undefined;
    }
    this.wearHat(mount?.kart !== undefined && !mount.kart.fit.bike, dt);
    this.wearLid(dt);
    if (mount?.kart?.fit.bike) {
      this.cycling(w, mount.kart);
    } else if (mount?.kart) {
      this.atTheWheel(w, mount.kart);
    } else if (mount) {
      this.sitting(w, mount);
    } else if (kneeling) {
      this.landing(w, down ? doing.landed : 1);
    } else if (way === "foot") {
      this.onFoot(w, doing.sprint, dt);
      if (doing.hop > 0.01) {
        this.hopping(w, doing.hop);
      }
      if (this.slide > 0.01) {
        this.skidding(w, this.slide);
      }
      if (doing.slip > 0.01) {
        this.slipping(w, doing.slip, doing.slope);
      }
      if (this.crossed > 0) {
        this.cuddling(w, this.crossed);
      }
      if (this.knelt > 0) {
        this.petting(w, this.knelt);
      }
      if (this.benched > 0) {
        this.resting(w, this.benched);
      }
      if (doing.helm !== undefined) {
        this.steering(w, doing.helm);
      }
    } else if (way === "climb") {
      this.climbing(w, doing.climbed);
    } else if (doing.falls) {
      this.falling(w);
    } else if (way === "swim") {
      this.swimming(w, dt);
    } else {
      this.flying(w, velocity.y, dt);
      w.roll = this.bank;
      this.skimming(w, doing.skim);
      this.diving(w, doing.dive);
      this.launching(w, doing.launch);
      this.braking(w, doing.brake);
    }
    if (!kneeling && !riding && doing.tuck > 0.01) {
      this.tucking(w, doing.tuck);
    }
    const heads = !kneeling && !riding && doing.header.much > 0.01;
    if (heads) {
      this.heading(w, doing.header);
    }
    // Legs that are running are where they are: only a change from one thing
    // to another is eased.
    const settle = down
      ? 26
      : way === "climb"
        ? 26
        : doing.tuck > 0.3 || heads
          ? 17
          : doing.launch > 0.5 || doing.skid || Math.abs(doing.brake) > 0.02
            ? 18
            : PERSON.settle * (1 + this.speed * 0.35);
    const k = 1 - Math.exp(-settle * dt);
    for (const j of JOINTS) {
      this.pose[j] += (w[j] - this.pose[j]) * k;
    }
    this.sat = way === "foot" && !kneeling && !riding ? doing.slip : 0;
    this.hold(!riding && (way === "foot" || kneeling));
    this.swing(dt, doing.dive);

    this.blink -= dt;
    if (this.blink < 0) {
      this.blink = 2 + Math.random() * 3.5;
    }
    this.picture.offset.x = this.blink < 0.12 ? 0.5 : 0;

    this.group.position.copy(doing.feet);
    this.group.scale.setScalar(size * this.height);
    // They are made facing south, and yaw is measured from north.
    // All three: the kart leaves them turned every way that it was lying.
    this.group.rotation.set(0, this.yaw + Math.PI + SKID.turn * this.slide, 0);
    this.astride = THREE.MathUtils.clamp(
      this.astride + (mount ? dt : -dt) / 0.38,
      0,
      1,
    );
    if (mount) {
      this.seat.copy(mount.seat);
      this.yaw = this.group.rotation.y = mount.yaw;
      this.group.rotation.y += Math.PI;
    }
    if (this.crossed > 0 && !riding) {
      this.crossLegs();
    }
    if (this.knelt > 0 && !riding) {
      this.stroke();
    }
    if (this.benched > 0 && !riding && this.bench) {
      const on = THREE.MathUtils.smoothstep(this.benched, 0, 1);
      const {position, scale} = this.group;
      const {x, y, z} = this.bench;
      // Their legs are bent, so it is by their hips that they are put there.
      spare.set(x, y + (BENCH.hips - this.high) * scale.y, z);
      position.lerp(spare, on);
      position.y += BENCH.up * Math.sin(Math.PI * on);
      const {hung} = this.bench;
      if (hung) {
        // To and fro with it, as if they hung from the same place.
        sway.identity().slerp(hung.turned, on);
        position.sub(hung.from).applyQuaternion(sway).add(hung.from);
        this.group.quaternion.premultiply(sway);
      }
    }
    if (this.toss) {
      this.toss.time += dt;
      if (!mount) {
        this.tossing(this.toss.time, this.toss.from);
      }
      if (this.toss.time > TOSS.lasts) {
        this.toss = null;
      }
    }
    if (this.astride > 0) {
      // Swung up on to it, or down, over the top of its back.
      const on = THREE.MathUtils.smoothstep(this.astride, 0, 1);
      const {position} = this.group;
      let tall = size * this.height;
      if (this.driving) {
        const fits = mount?.kart?.fit.seat.fits;
        if (fits !== undefined) {
          this.fits = fits;
        }
        // Not with their head out through the roof. Looked out of there is no
        // head to hit it, and their arms are the length that they were.
        if (this.head.visible && tall > this.fits) {
          tall = lerp(tall, this.fits, on);
          this.group.scale.setScalar(tall);
        }
        this.sitIn(mount, on, tall);
        return;
      }
      // Over into a corner with it, from where they sit.
      this.group.rotation.z = -(mount?.lean ?? 0) * on;
      spare.set(0, -(BONES.hip - 0.085) * tall, 0);
      spare.applyQuaternion(this.group.quaternion).add(this.seat);
      position.lerp(spare, on);
      position.y += 0.5 * Math.sin(Math.PI * on);
      this.knees.forEach((knee, n) => {
        // In against its sides.
        knee.rotation.z = (n ? 1 : -1) * 0.62 * on;
      });
    }
  }

  /** Taking something and throwing it: seconds since they began, and where it
   *  was then. */
  toss: {time: number; readonly from: THREE.Vector3} | null = null;

  /** Where the hand is that they throw with. */
  palm(out: THREE.Vector3): THREE.Vector3 {
    const elbow = this.elbows[1];
    elbow.updateWorldMatrix(true, false);
    return elbow.localToWorld(out.set(0, -0.25, 0));
  }

  /** One hand out for it, back over their shoulder, and forward. */
  private tossing(time: number, from: THREE.Vector3): void {
    const {group, arms, elbows} = this;
    const {take, back, go, lasts} = TOSS;
    const ease = THREE.MathUtils.smoothstep;
    const much = ease(time, 0, take) - ease(time, go + 0.08, lasts);
    if (much <= 0) {
      return;
    }
    group.updateMatrixWorld(true);
    const side = Math.sign(arms[1].position.x);
    const tall = BONES.hip + BONES.chest;
    target.set(side * 0.3, tall + 0.27, -0.24);
    group.localToWorld(target);
    target.lerp(from, 1 - ease(time, take, back));
    spare.set(side * 0.1, tall + 0.12, 0.42);
    target.lerp(group.localToWorld(spare), ease(time, back, go + 0.06));
    was.copy(arms[1].quaternion);
    const bent = elbows[1].rotation.x;
    reach(arms[1], elbows[1], target, {
      upper: BONES.upperArm,
      lower: 0.24,
      knee: false,
      pole: [side * 0.8, -0.6, -0.4],
    });
    spareTurn.copy(arms[1].quaternion);
    arms[1].quaternion.slerpQuaternions(was, spareTurn, much);
    elbows[1].rotation.x = lerp(bent, elbows[1].rotation.x, much);
  }

  /** Where the cat goes, in the world. */
  lap(out: THREE.Vector3): THREE.Vector3 {
    const {high, front} = CUDDLE.lap;
    return this.group.localToWorld(out.set(0, high, front));
  }

  /** Sat back on a bench, hands on their knees, looking about. */
  private resting(w: Pose, much: number): void {
    const to = (joint: Joint, angle: number): void => {
      w[joint] = lerp(w[joint], angle, much);
    };
    const swing = Math.sin(this.time * 2.3) * 0.1;
    // On one that swings, both feet out in front as it goes forwards, and
    // tucked in under it as it goes back.
    const hung = this.bench?.hung;
    const [left, right] = hung
      ? [-GARDEN_SWING.legs * hung.angle, -GARDEN_SWING.legs * hung.angle]
      : [swing, -swing];
    to("lean", 0);
    to("roll", 0);
    to("rise", 0);
    to("twist", 0);
    to("spine", -0.04 + 0.012 * Math.sin(this.time * 1.9));
    to("headX", 0.02 + 0.05 * Math.sin(this.time * 0.6));
    to("headY", 0.45 * Math.sin(this.time * 0.37));
    to("thighL", -1.5);
    to("thighR", -1.5);
    to("legsZ", 0.06);
    to("kneeL", 1.4 + left);
    to("kneeR", 1.4 + right);
    to("footL", 0.1);
    to("footR", 0.1);
    to("armLx", -0.55);
    to("armRx", -0.55);
    to("armLz", 0.1);
    to("armRz", -0.1);
    to("elbowL", -0.55);
    to("elbowR", -0.55);
    if (this.bench?.exact) {
      this.holdingOn(w, much, this.bench.cheer ?? 0);
    }
  }

  /** On a ride: both hands on the bar in front, or up in the air. */
  private holdingOn(w: Pose, much: number, cheer: number): void {
    const wave = 0.16 * Math.sin(this.time * 9);
    const to = (joint: Joint, held: number, up: number): void => {
      w[joint] = lerp(w[joint], lerp(held, up, cheer), much);
    };
    to("headY", 0.25 * Math.sin(this.time * 0.9), 0);
    to("headX", 0.02, -0.12);
    to("armLx", -1, -2.85 + wave);
    to("armRx", -1, -2.85 - wave);
    to("armLz", 0.06, 0.4);
    to("armRz", -0.06, -0.4);
    to("elbowL", -0.35, -0.2);
    to("elbowR", -0.35, -0.2);
  }

  /** Down on one knee, bent over to a dog. */
  private petting(w: Pose, much: number): void {
    const to = (joint: Joint, angle: number): void => {
      w[joint] = lerp(w[joint], angle, much);
    };
    to("lean", 0);
    to("rise", 0);
    to("twist", 0);
    to("thighL", -1.5);
    to("kneeL", 1.5);
    to("footL", 0);
    to("thighR", 0.05);
    to("kneeR", 1.62);
    to("footR", 0.5);
    to("legsZ", 0.16);
    to("spine", 0.42 + 0.02 * Math.sin(this.time * 1.9));
    to("headX", 0.12 + 0.05 * Math.sin(this.time * 1.1));
    to("headY", -0.1 + 0.1 * Math.sin(this.time * 0.6));
    // The other hand is on the knee that is up.
    to("armLx", -0.75);
    to("armLz", 0.1);
    to("elbowL", -0.5);
  }

  /** Their right hand over its head and down the back of it, and up again. */
  private stroke(): void {
    if (!this.stroked) {
      return;
    }
    const {arms, elbows, group, time} = this;
    const {strokes, elbow} = DOGS.pets;
    const much = THREE.MathUtils.smoothstep(this.knelt, 0.4, 1);
    const round = (time * strokes) % 1;
    const down = THREE.MathUtils.smoothstep(round, 0, 0.65);
    const back = THREE.MathUtils.smoothstep(round, 0.65, 1);
    this.stroked(down - back, target);
    target.y += 0.05 * Math.sin(Math.PI * back) + CUDDLE.palm.thick;
    group.updateMatrixWorld(true);
    was.copy(arms[1].quaternion);
    const bent = elbows[1].rotation.x;
    reach(arms[1], elbows[1], target, {
      upper: BONES.upperArm,
      lower: CUDDLE.palm.along,
      knee: false,
      pole: [-elbow[0], elbow[1], elbow[2]],
    });
    arms[1].quaternion.slerpQuaternions(
      was,
      spareTurn.copy(arms[1].quaternion),
      much,
    );
    elbows[1].rotation.x = lerp(bent, elbows[1].rotation.x, much);
  }

  /** Looking down at what they have on their lap. */
  private cuddling(w: Pose, much: number): void {
    const to = (joint: Joint, angle: number): void => {
      w[joint] = lerp(w[joint], angle, much);
    };
    to("lean", 0);
    to("rise", 0);
    to("twist", 0);
    to("spine", 0.16 + 0.012 * Math.sin(this.time * 1.9));
    to("headX", 0.34 + 0.05 * Math.sin(this.time * 0.7));
    to("headY", 0.22 + 0.12 * Math.sin(this.time * 0.45));
    to("thighL", -1.3);
    to("thighR", -1.3);
    to("legsZ", 0.8);
    to("kneeL", 1.8);
    to("kneeR", 1.8);
    to("footL", 0.5);
    to("footR", 0.5);
  }

  /** Each ankle over in front of the other leg, one hand against the cat's
   *  side, and the other going along its back from its head to its tail. */
  private crossLegs(): void {
    const {group, arms, elbows, thighs, knees} = this;
    const much = THREE.MathUtils.smoothstep(this.crossed, 0, 1);
    group.updateMatrixWorld(true);
    /** As far that way as they are down. */
    const put = (
      root: THREE.Group,
      joint: THREE.Group,
      limb: Parameters<typeof reach>[3],
    ): void => {
      was.copy(root.quaternion);
      const bent = joint.rotation.x;
      reach(root, joint, target, limb);
      root.quaternion.slerpQuaternions(
        was,
        spareTurn.copy(root.quaternion),
        much,
      );
      joint.rotation.x = lerp(bent, joint.rotation.x, much);
    };
    const [across, up, front] = CUDDLE.ankle;
    // Down the length of it slowly, and back to its head up off its fur.
    const round = (this.time * CUDDLE.strokes) % 1;
    const down = Math.min(1, round / 0.68);
    const back = Math.max(0, (round - 0.68) / 0.32);
    const ease = THREE.MathUtils.smoothstep;
    const along = ease(down, 0, 1) - ease(back, 0, 1);
    const lift = CUDDLE.lift * Math.sin(Math.PI * back);
    // How high its back is there, and which way that slopes.
    const {ends, high, side: flank} = CUDDLE.back;
    const place = along * (high.length - 1);
    const from = Math.min(high.length - 2, Math.floor(place));
    const over = lerp(high[from], high[from + 1], place - from) + lift;
    const slope =
      ((high[from] - high[from + 1]) * (high.length - 1)) / (ends[0] - ends[1]);
    for (const n of [0, 1]) {
      const side = n ? -1 : 1;
      target.set(-side * across, up, front - 0.045 * n);
      group.localToWorld(target);
      put(thighs[n], knees[n], {
        upper: BONES.thigh,
        lower: BONES.shin,
        knee: true,
        pole: [side, 0.12, 0.35],
      });
      this.lap(target);
      // The cat is as big as it is, however tall they are.
      if (n) {
        spare.set(lerp(ends[0], ends[1], along), over, 0);
        faces.set(slope, -1, 0).normalize();
      } else {
        spare.set(...flank);
        faces.set(0, 0, 1);
      }
      target.add(spare.applyQuaternion(group.quaternion));
      faces.applyQuaternion(group.quaternion);
      target.addScaledVector(faces, -CUDDLE.palm.thick * group.scale.y);
      const elbow = elbows[n];
      elbow.rotation.y = 0;
      put(arms[n], elbow, {
        upper: BONES.upperArm,
        lower: CUDDLE.palm.along,
        knee: false,
        pole: [side * CUDDLE.elbow[0], CUDDLE.elbow[1], CUDDLE.elbow[2]],
      });
      // The arm is turned over from the elbow down, for the palm to be flat
      // against it.
      elbow.updateWorldMatrix(true, false);
      faces.applyQuaternion(elbow.getWorldQuaternion(spareTurn).invert());
      elbow.rotation.y = much * Math.atan2(side * faces.z, -side * faces.x);
    }
  }

  private onFoot(w: Pose, sprint: number, dt: number): void {
    const {speed} = this;
    const going = Math.min(1, speed / 0.6);
    const run = THREE.MathUtils.smoothstep(speed, PERSON.walk, 5);
    this.stride += (speed / (0.8 + speed * 0.29)) * Math.PI * 2 * dt;
    const far = going * (0.42 + 0.5 * run);
    const breath = Math.sin(this.time * 1.9);
    for (const [s, thigh, knee, foot, armX, armZ, elbow] of [
      [1, "thighL", "kneeL", "footL", "armLx", "armLz", "elbowL"],
      [-1, "thighR", "kneeR", "footR", "armRx", "armRz", "elbowR"],
    ] as const) {
      const a = this.stride + (s > 0 ? 0 : Math.PI);
      const forward = Math.sin(a);
      // The knee folds as the leg comes through, and gives a little as it
      // takes the weight.
      const through = Math.max(0, Math.cos(a));
      w[thigh] = -forward * far - 0.22 * run * going;
      w[knee] =
        going * (0.12 + through * (0.75 + 1.05 * run) + 0.18 * run) + 0.03;
      w[foot] = going * (-0.12 * forward + 0.35 * run * Math.max(0, -forward));
      w[armX] = forward * going * (0.42 + 0.55 * run) + 0.02 * breath;
      w[armZ] = s * (0.2 + 0.02 * breath);
      w[elbow] = -0.32 - going * (0.2 + 1.25 * run);
    }
    w.legsZ = 0.075 * (1 - going);
    w.lean = 0.02 + 0.2 * run;
    w.twist = Math.sin(this.stride) * going * (0.08 + 0.16 * run);
    w.headX = -0.1 * run;
    // Stood still they shift about, and look around them now and then.
    const rest = 1 - going;
    w.headY =
      rest * 0.4 * Math.sin(this.time * 0.6) * Math.sin(this.time * 0.23);
    w.spine = 0.015 * breath * rest;
    // Not while they are only getting going, or for somebody up on the wall.
    const flat = sprint * THREE.MathUtils.smoothstep(speed, 4, PERSON.sprint);
    if (flat > 0) {
      this.sprinting(w, flat);
    }
    w.rise =
      run * going * 0.05 * Math.abs(Math.sin(this.stride)) - 0.003 * breath;
  }

  /** Down in the seat of the kart, leaning back against it and into the bends.
   *  Where their hands and feet go is worked out after: see `sitIn`. */
  private atTheWheel(w: Pose, kart: NonNullable<Mount["kart"]>): void {
    w.thighL = w.thighR = -1.9;
    w.kneeL = w.kneeR = 0.9;
    w.footL = -0.25 + 0.3 * kart.brake;
    w.footR = -0.25 + 0.3 * kart.gas;
    w.legsZ = 0.16;
    w.spine = kart.fit.seat.lean;
    w.headX = 0.22;
    // Looking where they are going to be.
    w.headY = 0.35 * kart.steer;
    w.armLx = w.armRx = -1.2;
    w.armLz = 0.25;
    w.armRz = -0.25;
    w.elbowL = w.elbowR = -0.4;
  }

  /** On a bicycle, leaning over the bars. sitIn has the hands and feet. */
  private cycling(w: Pose, kart: NonNullable<Mount["kart"]>): void {
    const pushes = Math.max(0, kart.gas);
    w.thighL = w.thighR = -1.2;
    w.kneeL = w.kneeR = 1;
    // Low over the bars to go fast, and sat up to slow down, looking ahead.
    w.spine =
      lerp(
        BIKES.bar.back[0],
        BIKES.bar.back[1],
        kart.tuck * (this.outOf ? BIKES.eyes.bends : 1),
      ) +
      0.06 * pushes;
    w.headX = 0.12 - w.spine * 0.85;
    w.headY = 0.5 * kart.steer;
    w.armLx = w.armRx = -0.9;
    w.elbowL = w.elbowR = -0.4;
    // From side to side as they push down on each pedal.
    w.roll = 0.035 * pushes * Math.sin(kart.cranks);
  }

  /** Puts them in it, however it lies, with their hands on the steering wheel
   *  as it goes round and a foot on each pedal. `on` is how far in they are,
   *  0 to 1, if they are only getting in or out. */
  private sitIn(mount: Mount | null, on: number, tall: number): void {
    const {group} = this;
    const {position, quaternion} = group;
    const kart = mount?.kart;
    if (kart) {
      quaternion.copy(kart.frame).multiply(HALF_TURN);
    }
    spare.set(0, 1, 0).applyQuaternion(quaternion);
    spare.multiplyScalar(-(BONES.hip - 0.02) * tall).add(this.seat);
    position.lerp(spare, on);
    position.y += 0.35 * Math.sin(Math.PI * on);
    this.knees.forEach(knee => (knee.rotation.z = 0));
    if (!kart || on < 0.6) {
      return;
    }
    group.updateMatrixWorld(true);
    const {hands, pedals, knob, bike} = kart.fit;
    const sin = Math.sin(hands.leans);
    const cos = Math.cos(hands.leans);
    for (const n of [0, 1]) {
      const side = n ? 1 : -1;
      // Round the rim with it, which leans back up the column.
      const a = kart.steer + side * hands.hold;
      const x = side * hands.wide * Math.cos(a);
      const up = side * hands.wide * Math.sin(a);
      target.set(
        hands.side + x + side * hands.grip[0],
        hands.high + up * sin + hands.grip[1],
        hands.back - up * cos + hands.grip[2],
      );
      if (knob && n === 0 && kart.shift > 0) {
        // Down to the gear lever, and up again.
        spare.set(knob[0], knob[1] + 0.03, knob[2] + 0.02);
        target.lerp(spare, kart.shift);
      }
      target.applyQuaternion(kart.frame).add(kart.at);
      if (this.gloved) {
        this.gloves.hold(n, kart, target);
      }
      reach(this.arms[n], this.elbows[n], target, {
        upper: BONES.upperArm,
        lower: this.gloved ? 0.2 : 0.24,
        knee: false,
        pole: this.gloved
          ? [
              side * -RALLY.gloves.elbow[0],
              RALLY.gloves.elbow[1],
              RALLY.gloves.elbow[2],
            ]
          : [side * -0.9, -1, -0.25],
      });
      const down = n ? kart.gas : kart.brake;
      target.set(
        pedals.side + side * pedals.apart,
        pedals.high,
        pedals.back - 0.03 * down,
      );
      if (bike) {
        // Round with it, and one of them down on the ground if it has stopped.
        const a = kart.cranks + (n ? 0 : Math.PI);
        target.y += bike.crank * Math.cos(a) + bike.sole[0];
        target.z = pedals.back - bike.crank * Math.sin(a) + bike.sole[1];
        if (n === 0) {
          target.lerp(spare.set(...bike.foot), kart.foot);
        }
      }
      target.applyQuaternion(kart.frame).add(kart.at);
      reach(this.thighs[n], this.knees[n], target, {
        upper: BONES.thigh,
        lower: BONES.shin,
        knee: true,
        pole: [side * -0.25, 0.6, 0.6],
      });
    }
  }

  /** On a horse with no saddle: legs down round its sides, hands in its mane,
   *  low over its neck the faster it goes, and rolling with it. */
  private sitting(w: Pose, mount: Mount): void {
    const fast = THREE.MathUtils.smoothstep(mount.speed, 5, 14);
    const going = THREE.MathUtils.smoothstep(mount.speed, 0.3, 4);
    const tip = mount.tip;
    w.thighL = w.thighR = -0.92 - 0.12 * fast;
    w.kneeL = w.kneeR = 0.95 + 0.3 * fast;
    w.footL = w.footR = 0.1;
    w.legsZ = 0.72;
    // Upright however the horse is tipped, and up out of a jump.
    w.lean = 0.04 + 0.34 * fast + tip * 0.35;
    w.spine = 0.05 * going + 0.12 * fast - tip * 0.3;
    w.headX = -0.3 * fast;
    w.armLx = w.armRx = -0.62 - 0.35 * fast;
    w.armLz = 0.1;
    w.armRz = -0.1;
    w.elbowL = w.elbowR = -0.62 + 0.15 * fast;
    w.rise = 0.02 * fast + 0.012 * Math.sin(this.time * 1.9);
    // Down low along its neck in a dive.
    const down = THREE.MathUtils.smoothstep(tip, 0.5, 0.9);
    w.lean = lerp(w.lean, 1.15, down);
    w.spine = lerp(w.spine, 0.25, down);
    w.headX = lerp(w.headX, -0.75, down);
    // Elbows out, or from behind they have no arms.
    w.armLx = w.armRx = lerp(w.armLx, -1.05, down);
    w.armLz = lerp(w.armLz, 0.85, down);
    w.armRz = lerp(w.armRz, -0.85, down);
    w.elbowL = w.elbowR = lerp(w.elbowL, -0.75, down);
    // Reared up under them, they lean in to its neck and hold on.
    const up = THREE.MathUtils.smoothstep(-tip, 0.35, 0.7);
    if (up > 0 && mount.speed < 1) {
      w.lean = lerp(w.lean, 0.3, up);
      w.spine = lerp(w.spine, 0.12, up);
      w.headX = lerp(w.headX, -0.15, up);
      w.armLx = w.armRx = lerp(w.armLx, -1.25, up);
      w.elbowL = w.elbowR = lerp(w.elbowL, -0.35, up);
    }
    // Straight up into the sky they go over backwards with it, off its neck,
    // and hang on to its mane.
    const sky = THREE.MathUtils.smoothstep(-tip, 0.9, 1.25);
    w.lean = lerp(w.lean, -0.8, sky);
    w.spine = lerp(w.spine, 0.1, sky);
    w.headX = lerp(w.headX, 0.05, sky);
    w.armLx = w.armRx = lerp(w.armLx, -1.25, sky);
    w.elbowL = w.elbowR = lerp(w.elbowL, -0.35, sky);
  }

  /** Flat out, as sprinters go: bent forward from the ankles, the knees driven
   *  up to the waist and the heels flicked up behind, and stiff arms bent
   *  square and pumped from the hip to the chin. */
  private sprinting(w: Pose, much: number): void {
    const to = (joint: Joint, angle: number): void => {
      w[joint] = lerp(w[joint], angle, much);
    };
    for (const [s, thigh, knee, foot, armX, armZ, elbow] of [
      [1, "thighL", "kneeL", "footL", "armLx", "armLz", "elbowL"],
      [-1, "thighR", "kneeR", "footR", "armRx", "armRz", "elbowR"],
    ] as const) {
      const a = this.stride + (s > 0 ? 0 : Math.PI);
      const forward = Math.sin(a);
      const through = Math.max(0, Math.cos(a));
      to(thigh, forward > 0 ? -1.62 * forward - 0.3 : -0.95 * forward - 0.3);
      // Folded tight as it comes through, still bent at the top of the drive,
      // and straight as it pushes off.
      to(knee, 0.1 + 1.95 * through + 1.1 * Math.max(0, forward));
      to(foot, 0.55 * Math.max(0, -forward) - 0.15 * Math.max(0, forward));
      to(armX, forward > 0 ? 1.15 * forward : 1.55 * forward);
      to(armZ, s * 0.13);
      // Opens a little behind them, and closes in front.
      to(elbow, -1.65 + 0.35 * forward);
    }
    to("lean", PERSON.sprintLean);
    to("twist", Math.sin(this.stride) * 0.3);
    // Eyes on the line, whatever the rest of them is doing.
    to("headX", -0.36);
    to("spine", 0.08);
  }

  /** Over a wall as over a hurdle: one leg out in front, the other folded up
   *  behind, and the opposite arm reaching. */
  private hopping(w: Pose, much: number): void {
    const to = (joint: Joint, angle: number): void => {
      w[joint] = lerp(w[joint], angle, much);
    };
    to("lean", 0.3);
    to("spine", 0.15);
    to("twist", 0.2);
    to("rise", 0);
    to("headX", -0.35);
    to("thighL", -1.55);
    to("kneeL", 0.55);
    to("footL", -0.1);
    to("thighR", 0.45);
    to("kneeR", 1.7);
    to("footR", 0.6);
    to("legsZ", 0.12);
    to("armRx", -1.5);
    to("armRz", -0.3);
    to("elbowR", -0.35);
    to("armLx", 0.9);
    to("armLz", 0.6);
    to("elbowL", -0.7);
  }

  private flying(w: Pose, up: number, dt: number): void {
    const fast = THREE.MathUtils.smoothstep(this.speed, 1, PERSON.proneAt);
    const slow = 1 - fast;
    this.stride += dt * 2.1;
    const bob = Math.sin(this.time * 1.7);
    const kick = Math.sin(this.time * 9) * 0.06;
    // Climbing they point up, and coming down they point down, but not so far
    // that they would be on their head.
    const climb = THREE.MathUtils.clamp(
      up / (Math.abs(up) + this.speed + 4),
      -1,
      1,
    );
    w.lean = fast * PERSON.prone - climb * (fast * 0.5 - slow * 0.08);
    w.headX = -fast * (0.75 - climb * 0.3) - slow * climb * 0.35;
    w.spine = -0.12 * fast;
    // Arms out like wings. Held out in front, as somebody in a cape would,
    // they are too short to be seen past a head that size.
    w.armLx = lerp(-0.12 + 0.08 * bob, 0.1, fast);
    w.armLz = lerp(0.75 + 0.1 * bob, 1.42 + 0.04 * bob, fast);
    w.elbowL = lerp(-0.35, -0.08, fast);
    w.armRx = lerp(-0.12 - 0.08 * bob, 0.1, fast);
    w.armRz = lerp(-0.75 - 0.1 * bob, -1.42 - 0.04 * bob, fast);
    w.elbowR = lerp(-0.35, -0.08, fast);
    w.thighL = lerp(-0.5 + 0.06 * bob, 0.1 + kick, fast);
    w.kneeL = lerp(1.0, 0.1, fast);
    w.thighR = lerp(-0.06 - 0.05 * bob, 0.05 - kick, fast);
    w.kneeR = lerp(0.28, 0.3, fast);
    w.footL = w.footR = 0.55 + 0.35 * fast;
    w.legsZ = 0.05;
    w.rise = 0.03 * bob * slow;
  }

  /** Head first, with their arms back along their sides, shaking in the wind:
   *  as much of that as it is a dive. */
  private diving(w: Pose, much: number): void {
    if (much <= 0) {
      return;
    }
    const shake = 0.05 * Math.sin(this.time * 31) * much;
    const other = 0.05 * Math.sin(this.time * 37 + 1) * much;
    const to = (joint: Joint, angle: number): void => {
      w[joint] = lerp(w[joint], angle, much);
    };
    to("lean", 2.55);
    to("spine", -0.1);
    to("headX", -0.7);
    // Out wide and forward: straight in front of them their head hides them,
    // and back along their sides they are lost against the rest.
    to("armLx", -2.5 + shake);
    to("armLz", 1.05 + other);
    to("elbowL", -0.12);
    to("armRx", -2.5 + other);
    to("armRz", -1.05 + shake);
    to("elbowR", -0.12);
    to("thighL", 0.08 + other);
    to("kneeL", 0.12);
    to("thighR", -0.3 + shake);
    to("kneeR", 0.75);
    to("footL", 0.9);
    to("footR", 0.9);
    to("legsZ", 0.05);
  }

  /** One hand down in the water, and looking along it. */
  /** Stood up at the wheel of a boat, both hands on it. */
  private steering(w: Pose, {over, high}: {over: number; high: number}): void {
    // Up or down to where it is.
    const reach = -0.95 - (high - SAILING.wheel.high) * 1.6;
    w.armLx = reach - 0.28 * over;
    w.armRx = reach + 0.28 * over;
    w.armLz = -0.12;
    w.armRz = 0.12;
    w.elbowL = w.elbowR = -0.45;
    w.legsZ = 0.16;
    w.twist = 0.1 * over;
    w.roll = 0.05 * over;
  }

  private skimming(w: Pose, much: number): void {
    const to = (joint: Joint, angle: number): void => {
      w[joint] = lerp(w[joint], angle, much);
    };
    const jolt = 0.06 * Math.sin(this.time * 23) * much;
    to("lean", 1.42);
    to("roll", w.roll + 0.16);
    to("armRx", -1.5 + jolt);
    to("armRz", -0.35);
    to("elbowR", -0.05 + jolt);
    to("headX", -0.95);
  }

  /** Hand over hand: one arm reaching right up as the other pulls down to the
   *  shoulder, and the knee on that side drawn up to push off from. */
  private climbing(w: Pose, gone: number): void {
    const a = gone * PERSON.climbs;
    for (const [s, thigh, knee, foot, armX, armZ, elbow] of [
      [1, "thighL", "kneeL", "footL", "armLx", "armLz", "elbowL"],
      [-1, "thighR", "kneeR", "footR", "armRx", "armRz", "elbowR"],
    ] as const) {
      const up = Math.sin(a) * s;
      w[armX] = -2.15 - 0.8 * up;
      w[armZ] = s * 0.2;
      w[elbow] = -0.8 + 0.7 * up;
      // The other leg to the arm.
      w[thigh] = -0.95 + 0.8 * up;
      w[knee] = 1.4 - 0.9 * up;
      w[foot] = -0.2;
    }
    w.legsZ = 0.3;
    w.roll = 0.1 * Math.sin(a);
    w.twist = -0.14 * Math.sin(a);
    // Up in pulls, one for each hand, and not like a lift.
    w.rise = 0.05 * Math.sin(2 * a);
    w.headX = -0.3;
    w.lean = 0.04;
  }

  /** Down a roof sitting, with both arms up. */
  private slipping(w: Pose, much: number, slope: number): void {
    const to = (joint: Joint, angle: number): void => {
      w[joint] = lerp(w[joint], angle, much);
    };
    const wobble = Math.sin(this.time * 7) * 0.12;
    to("lean", -0.3);
    to("spine", 0.1);
    to("twist", 0);
    to("rise", 0);
    to("headX", 0.05);
    to("headY", 0);
    // Out in front along what they are sat on, one knee up a little.
    to("thighL", -1.25 + slope);
    to("kneeL", 0.08);
    to("footL", -0.1);
    to("thighR", -1.45 + slope);
    to("kneeR", 0.5);
    to("footR", -0.1);
    to("legsZ", 0.2);
    to("armLx", -0.7 + wobble);
    to("armLz", 1.9);
    to("elbowL", -0.3);
    to("armRx", -0.7 - wobble);
    to("armRz", -1.9);
    to("elbowR", -0.3);
  }

  /** Off something high, treading the air. */
  private falling(w: Pose): void {
    const a = this.time * 9;
    w.lean = 0.12;
    w.armLx = -0.5 + 0.35 * Math.sin(a);
    w.armRx = -0.5 - 0.35 * Math.sin(a);
    w.armLz = 2.1 + 0.25 * Math.cos(a);
    w.armRz = -2.1 + 0.25 * Math.cos(a);
    w.elbowL = w.elbowR = -0.35;
    w.thighL = -0.6 + 0.45 * Math.sin(a);
    w.thighR = -0.6 - 0.45 * Math.sin(a);
    w.kneeL = 0.8 - 0.35 * Math.sin(a);
    w.kneeR = 0.8 + 0.35 * Math.sin(a);
    w.legsZ = 0.16;
    w.headX = 0.2;
  }

  /** In a ball, with their arms round their knees. */
  private tucking(w: Pose, much: number): void {
    const to = (joint: Joint, angle: number): void => {
      w[joint] = lerp(w[joint], angle, much);
    };
    to("lean", -0.2);
    to("roll", 0);
    to("spine", 0.55);
    to("twist", 0);
    to("headX", 0.25);
    to("headY", 0);
    for (const [s, thigh, knee, foot, armX, armZ, elbow] of [
      [1, "thighL", "kneeL", "footL", "armLx", "armLz", "elbowL"],
      [-1, "thighR", "kneeR", "footR", "armRx", "armRz", "elbowR"],
    ] as const) {
      to(thigh, -2.05);
      to(knee, 2.25);
      to(foot, 0.35);
      to(armX, -1.25);
      to(armZ, s * 0.42);
      to(elbow, -0.75);
    }
    to("legsZ", 0.06);
  }

  /** Head first and all in one line, arms out in front, once they are over. */
  private heading(w: Pose, {much, over, bent}: Doing["header"]): void {
    const to = (joint: Joint, angle: number): void => {
      w[joint] = lerp(w[joint], angle, much);
    };
    // A push with the arms to begin with, that ends up over their head.
    to("lean", over);
    to("roll", 0);
    to("rise", 0);
    to("spine", 0.7 * bent);
    to("twist", 0);
    to("headX", 0.1);
    to("headY", 0);
    for (const [s, thigh, knee, foot, armX, armZ, elbow] of [
      [1, "thighL", "kneeL", "footL", "armLx", "armLz", "elbowL"],
      [-1, "thighR", "kneeR", "footR", "armRx", "armRz", "elbowR"],
    ] as const) {
      to(thigh, -bent);
      to(knee, 0.08);
      to(foot, 0.9);
      to(armX, -2.95);
      to(armZ, s * -0.12);
      to(elbow, -0.08);
    }
    to("legsZ", 0.02);
  }

  /** How wet they are, from 0 to 1. */
  soak(wet: number): void {
    if (this.bare) {
      return;
    }
    this.cloth.roughness = lerp(0.72, DRIP.shine, wet);
    this.cloth.color.setScalar(lerp(1, DRIP.dark, wet));
  }

  /** Somewhere on them that water would run off, however they are holding
   *  themselves: from the shoulders down, and never the head, nor an arm that
   *  is held up over it. As it is from their feet; or nothing, if there is
   *  nobody there to be wet. */
  wetPart(out: THREE.Vector3): THREE.Vector3 | null {
    if (this.bare) {
      return null;
    }
    const n = Math.random() < 0.5 ? 0 : 1;
    const [from, to] = [
      [this.arms[n], this.elbows[n]],
      [this.arms[n], this.thighs[n]],
      [this.thighs[n], this.knees[n]],
      [this.knees[n], this.feet[n]],
    ][Math.floor(Math.random() * 4)];
    const shoulder = this.arms[n].getWorldPosition(spare).y;
    from.getWorldPosition(out);
    out.lerp(to.getWorldPosition(spare), Math.random());
    out.y = Math.min(out.y, shoulder);
    return out.sub(this.group.position);
  }

  /** Straight up, with one fist over their head. */
  private launching(w: Pose, much: number): void {
    if (much <= 0) {
      return;
    }
    const shake = 0.04 * Math.sin(this.time * 33) * much;
    const to = (joint: Joint, angle: number): void => {
      w[joint] = lerp(w[joint], angle, much);
    };
    to("lean", 0.12);
    to("spine", -0.12);
    to("headX", -0.35);
    to("armRx", -3.05 + shake);
    to("armRz", -0.12);
    to("elbowR", 0);
    to("armLx", 0.25);
    to("armLz", 0.3 + shake);
    to("elbowL", -0.5);
    to("thighL", -0.55);
    to("kneeL", 1.15);
    to("thighR", 0.05);
    to("kneeR", 0.1 + shake);
    to("footL", 0.8);
    to("footR", 0.9);
  }

  /** Stopping in the air: their feet go on ahead of them, and they sit back
   *  against it with their arms flung out. */
  private braking(w: Pose, much: number): void {
    if (Math.abs(much) < 0.005) {
      return;
    }
    const to = (joint: Joint, angle: number): void => {
      w[joint] = lerp(w[joint], angle, much);
    };
    to("lean", -0.62);
    to("spine", 0.42);
    to("headX", 0.12);
    to("thighL", -0.98);
    to("kneeL", 0.32);
    to("footL", -0.25);
    to("thighR", -0.72);
    to("kneeR", 0.5);
    to("footR", -0.2);
    to("legsZ", 0.16);
    to("armLx", -0.75);
    to("armLz", 1.0);
    to("elbowL", -0.3);
    to("armRx", -0.6);
    to("armRz", -1.1);
    to("elbowR", -0.4);
  }

  /** Down on one knee with a fist on the ground, the other arm flung out
   *  behind; and then the head comes up. */
  private landing(w: Pose, since: number): void {
    const up = THREE.MathUtils.smoothstep(since, 0.25, 0.6);
    w.thighL = -1.5;
    w.kneeL = 1.5;
    w.thighR = 0.05;
    w.kneeR = 1.62;
    w.footR = 0.5;
    w.legsZ = 0.16;
    w.spine = 0.98 - 0.1 * up;
    w.twist = -0.22;
    // Straight down from a chest that is leaning over.
    w.armRx = -1.02 + 0.1 * up;
    w.armRz = -0.12;
    w.elbowR = -0.05;
    w.armLx = 0.95;
    w.armLz = 0.85;
    w.elbowL = -0.15;
    w.headX = lerp(0.1, -0.95, up);
  }

  /** Stopping from flat out: both feet planted, wide apart, and sliding on
   *  them with their knees giving and their weight thrown back against it,
   *  arms flung out. Then, as it ends, up to their full height with their feet
   *  still where they were, and a look around. */
  private skidding(w: Pose, much: number): void {
    const tall = 1 - THREE.MathUtils.smoothstep(this.speed, 1, 7);
    const to = (joint: Joint, sliding: number, stood: number): void => {
      w[joint] = lerp(w[joint], lerp(sliding, stood, tall), much);
    };
    to("lean", -0.24, 0);
    to("roll", 0.06, 0);
    to("rise", 0, 0);
    // Bent so that both are down on the ground, and flat on it.
    to("thighL", -0.68, -0.1);
    to("kneeL", 0.52, 0.04);
    to("footL", 0.4, 0.06);
    to("thighR", -0.5, 0.08);
    to("kneeR", 1.35, 0.04);
    to("footR", -0.61, -0.12);
    to("legsZ", 0.4, 0.26);
    to("spine", 0.3, -0.06);
    to("twist", -0.28, 0);
    to("armLx", -0.45, 0.06);
    to("armLz", 1.15, 0.34);
    to("elbowL", -0.4, -0.3);
    to("armRx", 0.5, 0.06);
    to("armRz", -1.2, -0.34);
    to("elbowR", -0.35, -0.3);
    to("headX", -0.12, -0.16);
    to("headY", -SKID.turn * 0.8, 0.3);
  }

  private swimming(w: Pose, dt: number): void {
    const fast = Math.min(1, this.speed / 1.6);
    this.stride += dt * lerp(3.2, 6.4, fast);
    const a = this.stride;
    const kick = Math.sin(this.time * 13);
    w.lean = fast * 1.42;
    w.roll = fast * 0.2 * Math.sin(a);
    w.headX = -fast * 0.85;
    // A front crawl: each arm goes right round, over the top and through.
    for (const [s, armX, armZ, elbow] of [
      [1, "armLx", "armLz", "elbowL"],
      [-1, "armRx", "armRz", "elbowR"],
    ] as const) {
      const b = a + (s > 0 ? 0 : Math.PI);
      w[armX] = lerp(-0.6 + 0.25 * Math.sin(a), -1.5 - 1.5 * Math.sin(b), fast);
      w[armZ] =
        s * lerp(1.0 + 0.25 * Math.cos(a), 0.25 + 0.3 * Math.cos(b), fast);
      w[elbow] = lerp(-0.7, -0.35 - 0.5 * Math.max(0, Math.cos(b)), fast);
    }
    w.thighL = lerp(-0.45 + 0.35 * Math.sin(a), kick * 0.22, fast);
    w.thighR = lerp(-0.45 - 0.35 * Math.sin(a), -kick * 0.22, fast);
    w.kneeL = lerp(0.8, 0.2, fast);
    w.kneeR = lerp(0.8, 0.2, fast);
    w.footL = w.footR = 0.8;
    w.legsZ = 0.08;
    w.rise = 0.025 * Math.sin(this.time * 1.4);
  }

  /** Puts every joint where the pose has it. */
  private hold(standing: boolean): void {
    const p = this.pose;
    this.tilt.rotation.set(p.lean, 0, p.roll);
    // On the ground, their hips are however high the straighter leg makes
    // them, so that a foot is always on it.
    const leg = (thigh: number, knee: number): number =>
      BONES.thigh * Math.cos(thigh) +
      BONES.shin * Math.cos(thigh + knee) +
      BONES.foot;
    const stands = standing
      ? lerp(
          Math.max(
            leg(p.thighL + p.lean, p.kneeL),
            leg(p.thighR + p.lean, p.kneeR),
          ),
          // Sat down, it is not their feet that they are on.
          CLIMB.slip.seat,
          this.sat,
        )
      : BONES.hip;
    const down = THREE.MathUtils.smoothstep(this.crossed, 0, 1);
    const high = lerp(stands, CUDDLE.seat, standing ? down : 0);
    // Leaning turns them about their middle, which would swing their hips
    // back and up; a runner's stay over their feet.
    this.high = high;
    const below = MIDDLE - high;
    this.hips.position.set(
      0,
      -below + p.rise,
      standing ? -below * Math.sin(p.lean) * 0.5 : 0,
    );
    this.chest.rotation.set(p.spine, p.twist, 0);
    this.head.rotation.set(p.headX, p.headY - p.twist * 0.8, 0);
    this.arms[0].rotation.set(p.armLx, 0, p.armLz);
    this.arms[1].rotation.set(p.armRx, 0, p.armRz);
    this.elbows[0].rotation.x = p.elbowL;
    this.elbows[1].rotation.x = p.elbowR;
    this.elbows[0].rotation.y = this.elbows[1].rotation.y = 0;
    this.thighs[0].rotation.set(p.thighL, 0, p.legsZ);
    this.thighs[1].rotation.set(p.thighR, 0, -p.legsZ);
    this.knees[0].rotation.x = p.kneeL;
    this.knees[1].rotation.x = p.kneeR;
    this.feet[0].rotation.x = p.footL;
    this.feet[1].rotation.x = p.footR;
  }

  /** Hair that hangs is a weight on a spring, blown back by going fast. */
  private swing(dt: number, dive: number): void {
    const hang = Math.max(dive * 1.1, Math.min(0.9, this.speed * 0.09));
    const bounce =
      Math.sin(this.stride * 2) * Math.min(0.35, this.speed * 0.05);
    this.blowing += ((hang + bounce - this.blown) * 60 - this.blowing * 7) * dt;
    this.blown += this.blowing * dt;
    const tip = this.pose.headX;
    this.curtain?.tip(tip);
    for (const {joint, lean, at, inner} of this.tails) {
      rootOf(at, tip, joint.position);
      // Down is down, whichever way up the head is.
      const over = this.pose.lean + this.pose.headX;
      joint.rotation.x = clearOf(
        inner,
        joint.position,
        tip,
        this.blown - over * 0.6,
      );
      joint.rotation.z = lean * (0.1 + this.blown * 0.35);
    }
  }
}

const {lerp} = THREE.MathUtils;
