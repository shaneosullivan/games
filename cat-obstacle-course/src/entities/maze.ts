import * as THREE from "three";
import {CAT, MAZE} from "../config";
import {PALETTE as C, surface} from "../render/materials";
import {MAZE_ROOM, TOP} from "../world/house";
import {Kit, solid, type Solid} from "../world/kit";
import {
  back,
  COLS,
  GAP,
  HEDGE,
  laneX,
  next,
  open,
  PEN,
  PITCH,
  PLACES,
  ROWS,
  type Way,
  WAYS,
} from "../world/maze";
import {
  type Chaser,
  Cucumber,
  Hoover,
  Hose,
  penned,
  Pup,
  type Going,
} from "./chasers";
import type {Dog} from "./dog";

export type Who = "vacuum" | "puppy" | "hose" | "cucumber";

/** Something for the game to make a noise about. */
export type MazeNews =
  | {what: "biscuit"; nth: number}
  | {what: "catnip" | "bonus out" | "extra" | "cleared"}
  | {what: "bonus"; points: number; at: THREE.Vector3}
  | {what: "out" | "caught"; who: Who}
  | {what: "eaten"; who: Who; points: number; at: THREE.Vector3};

/** `pen`: waiting. `leaving` and `entering`: through the gate. `home`: a pair
 *  of eyes, on its way back. */
/** `done` is a pair of eyes back in the pen. In the arcade they grew a new
 *  ghost and came out again; here, once eaten is eaten until the next game. */
type State = "pen" | "leaving" | "out" | "home" | "entering" | "done";

interface One {
  who: Who;
  body: Chaser;
  /** The column of the pen it waits in, and the corner it thinks of as its. */
  bed: number;
  corner: readonly [number, number];
  state: State;
  /** Has the cat eaten it? */
  beaten: boolean;
  /** The place it last left, the way it went, and how far it has got. */
  c: number;
  r: number;
  way: Way;
  gone: number;
  scared: boolean;
  x: number;
  z: number;
  wasX: number;
  wasZ: number;
  speed: number;
  heading: number;
}

/** From the last lane to the wall, or as good as: each end of the tunnel. */
const END = 0.6;
const row = (r: number): number =>
  -(MAZE_ROOM.d0 + MAZE_ROOM.first + r * PITCH);
const DOORSTEP = PEN.row + 1;
const EDGE = laneX(COLS - 1) + END;

const isTunnel = (c: number, r: number, way: Way): boolean =>
  r === PEN.row && ((c === 0 && way === 1) || (c === COLS - 1 && way === 3));

/** How many places it is from everywhere to the gate of the pen. */
function wayHome(): Map<string, number> {
  const far = new Map([[`${PEN.door},${DOORSTEP}`, 0]]);
  const queue: Array<[number, number]> = [[PEN.door, DOORSTEP]];
  for (const [c, r] of queue) {
    for (const way of [0, 1, 2, 3] as const) {
      const [nc, nr] = next(c, r, way);
      if (open(c, r, way) && !far.has(`${nc},${nr}`)) {
        far.set(`${nc},${nr}`, far.get(`${c},${r}`)! + 1);
        queue.push([nc, nr]);
      }
    }
  }
  return far;
}

/** A biscuit in the shape of a fish, lying flat: it is only seen from above. */
function biscuit(): THREE.BufferGeometry {
  const k = new Kit();
  k.ball(0.035, 0, 0, 0.13, 0.06, 0.085, 0xffd9a0, 7);
  const tail = new THREE.ConeGeometry(0.085, 0.12, 3);
  tail.rotateZ(-Math.PI / 2);
  tail.scale(1, 0.5, 1);
  tail.translate(-0.11, 0, 0);
  k.add(tail, 0xffc27a);
  return k.mesh(surface()).geometry;
}

function catnip(): THREE.Mesh {
  const k = new Kit();
  k.of("wool").ball(0, 0, 0, 0.3, 0.3, 0.3, 0x7ddb5f);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leaf = new THREE.SphereGeometry(1, 8, 6);
    leaf.scale(0.12, 0.03, 0.24);
    leaf.translate(0, 0.05, 0.3);
    leaf.rotateX(-0.6);
    leaf.rotateY(a);
    k.add(leaf, i % 2 ? 0x3fa34a : 0xb6f28d);
  }
  return k.mesh(surface());
}

function saucer(): THREE.Mesh {
  const k = new Kit();
  k.of("gloss").cylinder(0, 0, -0.2, 0.26, 0.14, 0x7fc8f0, 0.5);
  k.cylinder(0, 0, -0.07, 0.43, 0.03, C.white);
  k.ball(0.08, 0.05, -0.03, 0.12, 0.05, 0.12, 0xfffdf4);
  return k.mesh(surface());
}

function prawn(): THREE.Mesh {
  const k = new Kit();
  k.of("gloss");
  for (let i = 0; i < 9; i++) {
    const a = -0.6 + i * 0.42;
    const r = 0.19 - i * 0.012;
    k.ball(
      Math.cos(a) * 0.3,
      Math.sin(a) * 0.3,
      0,
      r * 0.85,
      r,
      r * 0.85,
      i % 2 ? 0xff8f6b : 0xffb59a,
    );
  }
  k.ball(0.02, -0.46, 0, 0.05, 0.03, 0.17, C.red);
  k.ball(0.26, -0.44, 0, 0.12, 0.03, 0.1, C.red);
  return k.mesh(surface());
}

/**
 * The midnight maze: eat everything, and mind the four that live in it.
 *
 * Each of them has the mind of one of the arcade four, which is what makes
 * them hard to second-guess together and easy to learn one at a time:
 *
 * - the vacuum goes for where the cat is, and hurries at the end (Blinky);
 * - the puppy goes for where the cat will be, to get in front of it (Pinky);
 * - the hose goes by where the cat and the vacuum both are, so there is no
 *   knowing (Inky);
 * - the cucumber comes at it boldly, loses its nerve, and goes home (Clyde).
 *
 * None of them ever thinks further ahead than the next turning, and none ever
 * turns round, but for when they all do at once.
 */
export class Maze {
  readonly group = new THREE.Group();
  readonly solids: Array<Solid>;
  readonly total: number;
  eaten = 0;
  score = 0;
  cleared = false;
  /** Seconds left of catnip, and of everything standing still. */
  brave = 0;
  stopped = 0;
  onNews: (news: MazeNews) => void = () => {};

  private readonly ones: Array<One>;
  private readonly food: Array<{x: number; z: number; eaten: boolean}> = [];
  private readonly biscuits: THREE.InstancedMesh;
  private readonly nips: Array<{mesh: THREE.Mesh; eaten: boolean}> = [];
  private readonly nice: Array<THREE.Mesh>;
  private readonly niceAt = new THREE.Vector3();
  private readonly gate: THREE.Mesh;
  private readonly gateSolid: Solid;
  private readonly home = wayHome();
  private readonly pup: Pup;
  private readonly grid = new THREE.Matrix4();
  private readonly watch = new THREE.Vector3();

  /** How many times they have changed their minds: `MAZE.turns`, by turns. */
  private turn = 0;
  private turnFor = 0;
  /** Biscuits since the last one came out, and seconds since a biscuit. */
  private counted = 0;
  private idle = 0;
  private again = false;
  /** How many have been caught on this catnip, and whether it has mouth full. */
  private streak = 0;
  private full = 0;
  /** Seconds left of the nice thing, which one, and how many there have been. */
  private niceFor = 0;
  private niceNo = 0;
  /** The way the cat is going, or was last. */
  private way: Way = 0;
  private moving = false;
  private inside = false;
  private down = 0;
  /** How much slower they all go, for a cat that keeps being caught. */
  private mercy = 1;

  constructor(dog: Dog) {
    this.pup = new Pup(dog);
    const make = (
      who: Who,
      body: Chaser,
      bed: number,
      corner: readonly [number, number],
    ): One => ({
      who,
      body,
      bed,
      corner,
      state: "pen",
      beaten: false,
      c: 0,
      r: 0,
      way: 0,
      gone: 0,
      scared: false,
      x: 0,
      z: 0,
      wasX: 0,
      wasZ: 0,
      speed: 0,
      heading: 0,
    });
    const hose = new Hose();
    // The corners they had in the arcade, just off the edge of the plan.
    this.ones = [
      make("vacuum", new Hoover(), PEN.door - 0.5, [COLS, ROWS]),
      make("puppy", this.pup, PEN.door, [-1, ROWS]),
      make("hose", hose, PEN.from, [COLS, -1]),
      make("cucumber", new Cucumber(), PEN.to, [-1, -1]),
    ];
    for (const {body} of this.ones) {
      this.group.add(body === hose ? hose.whole : body.group);
    }

    // Four lots of catnip, one up each side near each end; and a biscuit at
    // every other place, and half way to the next.
    const special = new Set([1, ROWS - 2].flatMap(r => [`0,${r}`, `6,${r}`]));
    for (const [c, r] of PLACES) {
      if (special.has(`${c},${r}`)) {
        const mesh = catnip();
        mesh.position.set(laneX(c), TOP + 0.42, row(r));
        this.nips.push({mesh, eaten: false});
        this.group.add(mesh);
      } else if (r !== PEN.row) {
        this.food.push({x: laneX(c), z: row(r), eaten: false});
      }
      for (const way of [0, 3] as const) {
        if (open(c, r, way) && !isTunnel(c, r, way) && r !== PEN.row) {
          this.food.push({
            x: laneX(c) + WAYS[way].c * (PITCH / 2),
            z: row(r) - WAYS[way].r * (PITCH / 2),
            eaten: false,
          });
        }
      }
    }
    this.total = this.food.length;
    this.biscuits = new THREE.InstancedMesh(
      biscuit(),
      surface(),
      this.food.length,
    );
    this.biscuits.frustumCulled = false;
    this.group.add(this.biscuits);

    this.nice = [saucer(), prawn()];
    this.niceAt.set(laneX(PEN.door), TOP + 0.45, row(PEN.row - 1));
    this.nice.forEach(mesh => {
      mesh.position.copy(this.niceAt);
      this.group.add(mesh);
    });

    // The way out.
    const d = -row(ROWS - 1) + PITCH / 2;
    const wide = PITCH - HEDGE;
    const k = new Kit();
    k.of("gloss");
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * (wide / 5);
      k.box(x, 0, 0, 0.17, 0.16, 1 + 0.12 * (2 - Math.abs(i - 2)), C.white);
      k.ball(x, 0, 1.06 + 0.12 * (2 - Math.abs(i - 2)), 0.1, 0.1, 0.1, C.gold);
    }
    k.box(0, 0.02, 0.3, wide, 0.12, 0.13, 0xff9ecb, 0.04);
    k.box(0, 0.02, 0.74, wide, 0.12, 0.13, 0xff9ecb, 0.04);
    this.gate = k.mesh(surface());
    this.gate.position.set(laneX(GAP), TOP, -d);
    this.group.add(this.gate);
    this.gateSolid = solid(laneX(GAP), d, wide, 0.3, TOP, TOP + 3);
    this.solids = [this.gateSolid];
    this.reset();
  }

  /** A whole new game. */
  reset(): void {
    this.eaten = this.score = this.down = 0;
    this.cleared = this.again = false;
    this.niceNo = 0;
    this.mercy = 1;
    for (const nip of this.nips) {
      nip.eaten = false;
    }
    this.food.forEach((f, i) => {
      f.eaten = false;
      this.lay(i);
    });
    this.gateSolid.y1 = TOP + 3;
    this.counted = 0;
    for (const one of this.ones) {
      one.beaten = false;
    }
    this.line();
  }

  /** The cat has been caught. What it has eaten stays eaten, chasers too. */
  regroup(): void {
    this.again = true;
    this.counted = 0;
    this.mercy = Math.max(MAZE.least, this.mercy * MAZE.mercy);
    this.line();
  }

  /** Everybody to their places. */
  private line(): void {
    this.brave = this.stopped = this.streak = this.full = 0;
    this.niceFor = this.idle = this.turn = this.turnFor = 0;
    this.way = 0;
    this.moving = this.inside = false;
    for (const one of this.ones) {
      const {x, z} = penned(one.bed);
      one.state = one.beaten ? "done" : "pen";
      one.scared = false;
      one.speed = 0;
      one.heading = 0;
      one.x = x;
      one.z = z;
      if (one.who === "vacuum" && !one.beaten) {
        // Already out, as it always was.
        this.letOut(one);
      }
      one.wasX = one.x;
      one.wasZ = one.z;
      one.body.settle(one.x, one.z);
    }
  }

  private letOut(one: One): void {
    one.state = "out";
    one.c = PEN.door;
    one.r = DOORSTEP;
    one.way = 1;
    one.gone = 0;
    one.x = laneX(one.c);
    one.z = row(one.r);
  }

  private lay(i: number): void {
    const {x, z, eaten} = this.food[i];
    const size = eaten ? 0 : 1.1;
    this.grid.makeRotationY(((i * 2.4) % 1.2) - 0.6);
    this.grid.scale(new THREE.Vector3(size, size, size));
    this.grid.setPosition(x, TOP + 0.3, z);
    this.biscuits.setMatrixAt(i, this.grid);
    this.biscuits.instanceMatrix.needsUpdate = true;
  }

  // ---- the cat ------------------------------------------------------------

  /** Is it in among the lanes, and not on the floor at either end? */
  private within(z: number): boolean {
    return z < row(0) + PITCH / 2 + 0.3 && z > row(ROWS - 1) - PITCH / 2 - 0.3;
  }

  /**
   * Which way to go, given which way the stick is pointing.
   *
   * The arcade stick only had four ways, and could be pushed before a turning
   * was reached: Pac-Man went on as he was until there was one. So does the
   * cat. Without that a thumb on glass is forever catching on corners.
   */
  steer(at: THREE.Vector3, wx: number, wz: number): {x: number; z: number} {
    const pushed = Math.hypot(wx, wz);
    this.moving = pushed > 0.15;
    if (!this.moving || !this.within(at.z)) {
      this.moving &&= this.within(at.z);
      return {x: wx, z: wz};
    }
    const across: Way = wx < 0 ? 1 : 3;
    const along: Way = wz < 0 ? 0 : 2;
    const [ax, az] = [Math.abs(wx), Math.abs(wz)];
    const wants: Array<Way> = ax > az ? [across] : [along];
    if (Math.min(ax, az) > 0.4 * Math.max(ax, az)) {
      wants.push(ax > az ? along : across);
    }
    // On as it was, but never the opposite of what it is being asked.
    if (this.way !== back(wants[0])) {
      wants.push(this.way);
    }
    const c = Math.max(0, Math.min(COLS - 1, Math.round(at.x / PITCH + 3)));
    const r = Math.max(
      0,
      Math.min(ROWS - 1, Math.round((row(0) - at.z) / PITCH)),
    );
    // How far past that place it is, across and up the room.
    const over = [at.x - laneX(c), row(r) - at.z] as const;
    const pace =
      (MAZE.cat / CAT.speed) *
      Math.min(1, pushed * 1.4) *
      (this.brave > 0 ? MAZE.brave : 1) *
      (this.full > 0 ? MAZE.munching : 1);
    for (const [i, way] of wants.entries()) {
      const {c: dx, r: dr} = WAYS[way];
      const [ahead, aside] = dx ? over : [over[1], over[0]];
      const sign = dx || dr;
      const on = this.opens(c, r, way);
      const lined = Math.abs(aside) < 0.28;
      if (lined && (on || ahead * sign < -0.02)) {
        this.way = way;
        const fix = Math.max(-0.7, Math.min(0.7, -aside * 5));
        return dx
          ? {x: sign * pace, z: -fix * pace}
          : {x: fix * pace, z: -sign * pace};
      }
      if (!lined && on && i < wants.length - (wants.length > 1 ? 1 : 0)) {
        // Nearly at the turning, or only just past it: to the middle first.
        const go = -Math.sign(aside) * pace;
        this.way = dx ? (go > 0 ? 0 : 2) : go > 0 ? 3 : 1;
        return dx ? {x: 0, z: -go} : {x: go, z: 0};
      }
    }
    return {x: 0, z: 0};
  }

  /** The ways that are open to a cat: the two in and out as well. */
  private opens(c: number, r: number, way: Way): boolean {
    if (c === GAP && r === 0 && way === 2) {
      return true;
    }
    if (c === GAP && r === ROWS - 1 && way === 0) {
      return this.cleared;
    }
    return open(c, r, way);
  }

  /** Has it gone into one end of the tunnel? Puts it at the other. */
  wraps(at: THREE.Vector3): boolean {
    if (
      Math.abs(at.z - row(PEN.row)) > 0.6 ||
      Math.abs(at.x) < EDGE ||
      this.way !== (at.x < 0 ? 1 : 3) ||
      !this.moving
    ) {
      return false;
    }
    at.x = -Math.sign(at.x) * (EDGE - 0.01);
    return true;
  }

  // ---- one step -----------------------------------------------------------

  /** `playing`: the cat has control of itself, so things can happen to it. */
  update(dt: number, cat: THREE.Vector3, playing: boolean): void {
    for (const one of this.ones) {
      one.wasX = one.x;
      one.wasZ = one.z;
    }
    const d = -cat.z;
    const here = d > MAZE_ROOM.d0 && d < MAZE_ROOM.d1;
    if (this.cleared) {
      this.down = Math.min(1, this.down + dt * 1.5);
    }
    if (!here || !playing) {
      return;
    }
    if (this.stopped > 0) {
      this.stopped -= dt;
      return;
    }
    const was = this.inside;
    this.inside = this.within(cat.z) && !this.cleared;
    if (this.inside) {
      if (!was) {
        // Everybody goes to their corners as it comes in, however long it
        // stood on the doormat.
        this.turnFor = 0;
        this.turn -= this.turn % 2;
      }
      this.eat(dt, cat);
      this.clock(dt);
    }
    for (const one of this.ones) {
      this.go(one, dt, cat);
      if (this.inside && this.meets(one, cat)) {
        return;
      }
    }
  }

  private eat(dt: number, cat: THREE.Vector3): void {
    const had = Math.floor(this.score / MAZE.extra);
    this.full = Math.max(0, this.full - dt);
    this.idle += dt;
    const near = (x: number, z: number): boolean =>
      Math.abs(x - cat.x) < MAZE.reach &&
      Math.abs(z - cat.z) < MAZE.reach &&
      Math.hypot(x - cat.x, z - cat.z) < MAZE.reach;
    this.food.forEach((f, i) => {
      if (f.eaten || !near(f.x, f.z)) {
        return;
      }
      f.eaten = true;
      this.lay(i);
      this.eaten++;
      this.counted++;
      this.score += MAZE.points.biscuit;
      this.idle = 0;
      // Long enough to last until the next one, when they come in a row.
      this.full = 0.2;
      this.onNews({what: "biscuit", nth: this.eaten});
      if (this.eaten === MAZE.meet) {
        this.onNews({what: "out", who: "vacuum"});
      }
      if (this.eaten === MAZE.bonus[this.niceNo]) {
        this.niceNo++;
        this.niceFor = MAZE.bonusFor;
        this.onNews({what: "bonus out"});
      }
    });
    for (const nip of this.nips) {
      const {x, z} = nip.mesh.position;
      if (!nip.eaten && near(x, z)) {
        nip.eaten = true;
        this.score += MAZE.points.catnip;
        this.brave = MAZE.catnip;
        this.streak = 0;
        this.idle = 0;
        this.ones.forEach(one => {
          if (one.state !== "home" && one.state !== "entering") {
            one.scared = true;
          }
        });
        this.turnRound();
        this.onNews({what: "catnip"});
      }
    }
    this.niceFor = Math.max(0, this.niceFor - dt);
    if (this.niceFor > 0 && near(this.niceAt.x, this.niceAt.z)) {
      this.niceFor = 0;
      const points = MAZE.points.bonus[this.niceNo - 1];
      this.score += points;
      this.onNews({what: "bonus", points, at: this.niceAt});
    }
    if (Math.floor(this.score / MAZE.extra) > had) {
      this.onNews({what: "extra"});
    }
    if (this.left === 0) {
      this.finish();
    }
  }

  private finish(): void {
    this.cleared = true;
    this.inside = false;
    this.brave = this.niceFor = 0;
    this.gateSolid.y1 = TOP - 1;
    // All friends now. They go home to bed.
    for (const one of this.ones) {
      one.scared = false;
      if (one.state === "out") {
        one.state = "home";
      }
    }
    this.onNews({what: "cleared"});
  }

  /** Who is to come out, and whether they are after the cat. */
  private clock(dt: number): void {
    if (this.brave > 0) {
      this.brave -= dt;
      if (this.brave <= 0) {
        this.brave = 0;
        this.ones.forEach(one => {
          one.scared = false;
        });
      }
    } else {
      // The clock stands still while they are frightened.
      this.turnFor += dt;
      if (this.turnFor > MAZE.turns[this.turn % 2]) {
        this.turn++;
        this.turnFor = 0;
        this.turnRound();
      }
    }
    const waiting = this.ones.find(one => one.state === "pen");
    if (waiting) {
      const which = this.ones.indexOf(waiting) - 1;
      const after = (this.again ? MAZE.outAgain : MAZE.out)[which] ?? 0;
      if (this.counted >= after || this.idle > MAZE.idle) {
        waiting.state = "leaving";
        this.idle = 0;
        this.onNews({what: "out", who: waiting.who});
      }
    }
  }

  /** All of them, at once: the one warning there is that they have changed
   *  their minds. */
  private turnRound(): void {
    for (const one of this.ones) {
      if (one.state === "out") {
        const long = isTunnel(one.c, one.r, one.way) ? END * 2 : PITCH;
        [one.c, one.r] = next(one.c, one.r, one.way);
        one.way = back(one.way);
        one.gone = long - one.gone;
      }
    }
  }

  private pace(one: One): number {
    if (one.state === "home" || one.state === "entering") {
      // After a win nobody has been caught, and there is no hurry.
      return MAZE.cat * (this.cleared ? 1 : MAZE.eyes);
    }
    if (one.state === "leaving") {
      return MAZE.cat * MAZE.tunnel;
    }
    if (one.r === PEN.row && one.state === "out") {
      return MAZE.cat * MAZE.tunnel;
    }
    if (one.scared) {
      return MAZE.cat * MAZE.scared;
    }
    let share: number = MAZE.chase;
    if (one.who === "vacuum") {
      for (const {left, speed} of MAZE.hurry) {
        share = this.total - this.eaten <= left ? speed : share;
      }
    }
    return MAZE.cat * share * this.mercy;
  }

  private go(one: One, dt: number, cat: THREE.Vector3): void {
    one.speed = this.pace(one);
    let step = one.speed * dt;
    const bed = penned(one.bed);
    const toward = (x: number, z: number): boolean => {
      const [dx, dz] = [x - one.x, z - one.z];
      const far = Math.hypot(dx, dz);
      if (far > 0.001) {
        this.face(one, dx, dz, dt);
      }
      const share = far > step ? step / far : 1;
      one.x += dx * share;
      one.z += dz * share;
      return share === 1;
    };
    switch (one.state) {
      case "pen":
      case "done":
        one.speed = 0;
        this.face(one, 0, 1, dt);
        return;
      case "leaving":
        // Along to the gate, and then out of it.
        if (Math.abs(one.x - laneX(PEN.door)) > 0.01) {
          toward(laneX(PEN.door), bed.z);
        } else if (toward(laneX(PEN.door), row(DOORSTEP))) {
          this.letOut(one);
        }
        return;
      case "entering":
        if (Math.abs(one.z - bed.z) > 0.01) {
          toward(laneX(PEN.door), bed.z);
        } else if (toward(bed.x, bed.z)) {
          // Itself again, and straight back out unless it is all over.
          one.state = one.beaten ? "done" : "pen";
          one.scared = false;
        }
        return;
      default:
    }
    while (step > 0) {
      const tunnel = isTunnel(one.c, one.r, one.way);
      const long = tunnel ? END * 2 : PITCH;
      if (one.gone + step < long) {
        one.gone += step;
        break;
      }
      step -= long - one.gone;
      one.gone = 0;
      [one.c, one.r] = next(one.c, one.r, one.way);
      if (one.state === "home" && one.c === PEN.door && one.r === DOORSTEP) {
        one.state = "entering";
        one.x = laneX(one.c);
        one.z = row(one.r);
        return;
      }
      one.way = this.choose(one, cat);
    }
    const {c: dx, r: dr} = WAYS[one.way];
    let along = one.gone;
    let from = laneX(one.c);
    if (isTunnel(one.c, one.r, one.way) && along > END) {
      along -= END * 2;
      from = -from;
    }
    one.x = from + dx * along;
    one.z = row(one.r) - dr * along;
    this.face(one, dx, -dr, dt);
  }

  private face(one: One, dx: number, dz: number, dt: number): void {
    const off = Math.atan2(dx, dz) - one.heading;
    const short = Math.atan2(Math.sin(off), Math.cos(off));
    one.heading += short * (1 - Math.exp(-11 * dt));
  }

  /** Which way at a turning: whichever ends up nearest what it is after. */
  private choose(one: One, cat: THREE.Vector3): Way {
    const ways = ([0, 1, 2, 3] as const).filter(
      way => way !== back(one.way) && open(one.c, one.r, way),
    );
    if (ways.length < 2) {
      return ways[0] ?? back(one.way);
    }
    if (one.state === "home") {
      return this.least(ways, way => {
        const [c, r] = next(one.c, one.r, way);
        return this.home.get(`${c},${r}`) ?? Infinity;
      });
    }
    if (one.scared) {
      return ways[Math.floor(Math.random() * ways.length)];
    }
    const [tc, tr] = this.target(one, cat);
    return this.least(ways, way => {
      const {c, r} = WAYS[way];
      return Math.hypot(one.c + c - tc, one.r + r - tr);
    });
  }

  private least(ways: ReadonlyArray<Way>, far: (way: Way) => number): Way {
    return ways.reduce((a, b) => (far(b) < far(a) - 1e-6 ? b : a));
  }

  /** In columns and rows, and quite possibly not in the maze at all. */
  private target(one: One, cat: THREE.Vector3): readonly [number, number] {
    const c = cat.x / PITCH + 3;
    const r = (row(0) - cat.z) / PITCH;
    if (!this.inside || this.turn % 2 === 0) {
      return one.corner;
    }
    const {c: dc, r: dr} = WAYS[this.way];
    switch (one.who) {
      case "puppy":
        return [c + dc * MAZE.ahead, r + dr * MAZE.ahead];
      case "hose": {
        // As far the other side of just in front of the cat as the vacuum is
        // on this side of it.
        const it = this.ones[0];
        const [vc, vr] = [it.x / PITCH + 3, (row(0) - it.z) / PITCH];
        return [2 * (c + dc * MAZE.aside) - vc, 2 * (r + dr * MAZE.aside) - vr];
      }
      case "cucumber":
        return Math.hypot(c - one.c, r - one.r) < MAZE.shy
          ? one.corner
          : [c, r];
      default:
        return [c, r];
    }
  }

  /** Everything there still is to eat. */
  get left(): number {
    return this.total - this.eaten + this.nips.filter(n => !n.eaten).length;
  }

  private meets(one: One, cat: THREE.Vector3): boolean {
    if (one.state !== "out" && one.state !== "leaving") {
      return false;
    }
    if (!one.body.touches(cat.x, cat.z, this.going(one, 1), MAZE.touch)) {
      return false;
    }
    if (one.scared) {
      const points = MAZE.points.chaser * 2 ** this.streak;
      this.streak++;
      this.score += points;
      one.scared = false;
      one.beaten = true;
      // From where its middle is, which for the hose is not where it was met.
      if (one.state === "leaving") {
        one.state = "entering";
      } else {
        one.state = "home";
      }
      this.stopped = MAZE.stop;
      const at = this.watch.clone().set(one.x, TOP + 0.8, one.z);
      this.onNews({what: "eaten", who: one.who, points, at});
      if (this.score % MAZE.extra < points) {
        this.onNews({what: "extra"});
      }
      return true;
    }
    this.onNews({what: "caught", who: one.who});
    return true;
  }

  // ---- one picture --------------------------------------------------------

  /** The nearest of them, for the cat to keep an eye on. */
  nearest(cat: THREE.Vector3): THREE.Vector3 {
    const near = this.ones.reduce((a, b) =>
      Math.hypot(b.x - cat.x, b.z - cat.z) <
      Math.hypot(a.x - cat.x, a.z - cat.z)
        ? b
        : a,
    );
    return this.watch.set(near.x, TOP + 0.7, near.z);
  }

  private readonly look = new THREE.Vector3();
  private going(one: One, alpha: number): Going {
    const {x, z, wasX, wasZ, heading, speed, scared, beaten} = one;
    // Not all the way back across the room, on its way through the tunnel.
    const jumped = Math.abs(x - wasX) > 3;
    return {
      x: jumped ? x : wasX + (x - wasX) * alpha,
      z: jumped ? z : wasZ + (z - wasZ) * alpha,
      heading,
      speed: this.stopped > 0 ? 0 : speed,
      scared,
      flash:
        scared &&
        this.brave < MAZE.warning &&
        Math.floor(this.brave * 4.6) % 2 === 0,
      eyes: beaten,
      watch: this.look,
    };
  }

  render(
    alpha: number,
    dt: number,
    time: number,
    cat: THREE.Vector3,
    seen: boolean,
  ): void {
    const was = this.group.visible;
    this.group.visible = seen;
    if (!seen) {
      if (was) {
        this.pup.release();
      }
      return;
    }
    this.look.copy(cat);
    for (const one of this.ones) {
      one.body.render(dt, time, this.going(one, alpha));
    }
    this.nips.forEach(({mesh, eaten}, i) => {
      mesh.visible = !eaten;
      mesh.rotation.y = time * 1.2 + i;
      mesh.scale.setScalar(1 + Math.sin(time * 6) * 0.14);
    });
    this.nice.forEach((mesh, i) => {
      mesh.visible =
        this.niceFor > 0 &&
        i === this.niceNo - 1 &&
        // On and off, just before it goes.
        (this.niceFor > 2 || Math.floor(this.niceFor * 6) % 2 === 0);
      mesh.rotation.y = Math.sin(time * 2) * 0.5;
      mesh.position.y = this.niceAt.y + Math.sin(time * 3) * 0.06;
    });
    const sunk = this.down * this.down * (3 - 2 * this.down);
    this.gate.position.y = TOP - 1.5 * sunk;
    this.gate.visible = sunk < 1;
  }
}
