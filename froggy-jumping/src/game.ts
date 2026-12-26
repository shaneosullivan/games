import {t} from "./core/words";
import * as THREE from "three";
import {Joystick} from "../../shared/touchControls";
import {
  CAMERA,
  CROWD,
  FLIES,
  FROG,
  JUMP,
  LAKE,
  MOSS,
  POINTS,
  SWIM,
  TOADSTOOL,
  TURN,
  OTTER,
  RESOLUTION,
  UNREFLECTED,
  WOBBLE,
} from "./config";
import {Music} from "./core/music";
import {Frog} from "./entities/frog";
import {Otter} from "./entities/otter";
import {type Scenery, makeScenery} from "./render/scenery";
import {Wake} from "./render/wake";
import {Hud} from "./ui/hud";
import {footprints, makeIslands, topAt} from "./world/islands";
import {makeShore} from "./world/shore";
import {
  type Island,
  type Lake,
  edgeAt,
  layLake,
  onCap,
  onIsland,
  reachFrom,
  seeded,
  toShore,
} from "./world/lake";
import {
  type HoopThing,
  type SwarmThing,
  buzz,
  insideHoop,
  makeHoops,
  makeSwarms,
  resetHoop,
  sideOf,
  takeHoop,
} from "./world/pickups";

/**
 * What the frog is doing: sitting ready to jump (and charging, while held),
 * in the air, swimming back after a miss, hopping up out of the water or
 * onto a toadstool, or across.
 */
type State = "ready" | "air" | "slide" | "swim" | "hop" | "done" | "eaten";

/** The physics is stepped at this, whatever the frame rate, so a jump of a
 *  given charge lands in the same place on every device. */
const STEP = 1 / 120;

export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(55, 1, 0.1, 1500);
  private readonly scenery: Scenery;
  private readonly lake: Lake;
  private readonly hoops: Array<HoopThing>;
  private readonly swarms: Array<SwarmThing>;
  private readonly prints = new THREE.Group();
  private readonly frog = new Frog();
  private readonly hud: Hud;
  private readonly stick: Joystick;

  private readonly pos = new THREE.Vector3();
  private readonly vel = new THREE.Vector3();
  private yaw = 0;
  /** The way the frog will turn itself, after landing; null once the stick
   *  has been touched. */
  private faceYaw: number | null = null;
  private state: State = "ready";
  /** The island it is on, or last left. */
  private on = 0;
  private furthest = 0;
  private charge = 0;
  private holding = false;
  private holdingId: number | null = null;
  /** The next jump is off a toadstool. */
  private boosted = false;
  private points = 0;
  private time = 0;
  private behind = 0;
  private hop: {
    from: THREE.Vector3;
    to: THREE.Vector3;
    t: number;
    long: number;
    high: number;
    then: () => void;
  } | null = null;
  private ripplesIn = 0;
  /** How long the jump in the air has been going, and how long it will
   *  last, for showing the right part of the frog's hop. */
  private flying = 0;
  private flightFor = 1;
  /** The frogs waiting on the far bank: see `CROWD`. */
  private readonly crowd: Array<{
    frog: Frog;
    at: THREE.Vector3;
    phase: number;
    rate: number;
  }> = [];

  private readonly marker: THREE.Mesh;
  private readonly dots: THREE.InstancedMesh;
  private readonly blob: THREE.Mesh;
  private readonly wake: Wake;
  private readonly music = new Music();
  private readonly splashes: Array<{
    rings: Array<THREE.Mesh>;
    drops: THREE.Points;
    speeds: Float32Array;
    t: number;
  }> = [];

  constructor(host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({antialias: true});
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, RESOLUTION.most),
    );
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.9;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.append(this.renderer.domElement);

    this.scenery = makeScenery(this.scene, this.renderer);
    this.lake = layLake();
    makeIslands(this.scene, this.lake.islands).forEach((mesh, i) => {
      if (this.lake.islands[i].kind === "wobbly") {
        this.floats.set(i, {
          mesh,
          tip: new THREE.Vector2(),
          spin: new THREE.Vector2(),
          bob: 0,
          rise: 0,
          phase: i * 1.7,
          shownTip: new THREE.Vector2(),
          shownBob: 0,
        });
      }
    });
    makeShore(this.scene, this.lake.shore);
    this.hoops = makeHoops(this.scene, this.lake.hoops);
    this.swarms = makeSwarms(this.scene, this.lake.swarms, seeded(5));
    this.scene.add(this.prints);
    this.frog.root.scale.setScalar(FROG.scale);
    this.scene.add(this.frog.root);
    this.scene.add(this.otter.root);
    this.gather();

    // Where the jump being charged will come down: a ring there, and a line
    // of dots along the way. Telling a child how far "longer" is matters
    // more than anything else on the screen.
    this.marker = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.55, 40),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    this.marker.rotation.x = -Math.PI / 2;
    this.dots = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.06, 8, 6),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.8,
      }),
      14,
    );
    this.dots.frustumCulled = false;
    this.blob = new THREE.Mesh(
      new THREE.CircleGeometry(0.28, 24),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      }),
    );
    this.blob.rotation.x = -Math.PI / 2;
    this.scene.add(this.marker, this.dots, this.blob);
    for (const thing of [this.marker, this.dots, this.blob]) {
      thing.layers.set(UNREFLECTED);
    }
    // The camera draws both layers; the reflection, only the first.
    this.camera.layers.enable(UNREFLECTED);
    this.wake = new Wake(this.scene);

    this.hud = new Hud(
      host,
      () => this.restart(),
      muted => this.music.setMuted(muted),
      () => this.music.stop(),
    );
    // A browser makes no sound until the page is touched, so the music
    // starts on the first touch or key, whatever it was for — and on the
    // first one after coming back to the game, if it was stopped by
    // leaving it. Waking it when it is playing does nothing.
    const wake = (): void => this.music.wake();
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    this.stick = new Joystick(host, {shows: "always", side: "left"});
    this.listen();
    this.restart();

    window.addEventListener("resize", this.resize);
    this.resize();
    let last = performance.now();
    const tick = (now: number): void => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.frame(dt);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /**
   * The crowd on the far bank, in a loose arc a little way inland from
   * where the frog will settle when it lands, all facing that spot.
   *
   * Placed from a seed, with room between each and the next, and never
   * where the frog itself will stand.
   */
  private gather(): void {
    const islands = this.lake.islands;
    const bank = islands[islands.length - 1];
    const before = islands[islands.length - 2];
    const water = Math.atan2(before.z - bank.z, before.x - bank.x);
    const settle = edgeAt(bank, water) * LAKE.settle;
    const spot = new THREE.Vector3(
      bank.x + Math.cos(water) * settle,
      0,
      bank.z + Math.sin(water) * settle,
    );
    const inland = water + Math.PI;
    const rng = seeded(31);
    const placed: Array<THREE.Vector3> = [];
    for (let tries = 0; placed.length < CROWD.count && tries < 500; tries++) {
      const a = inland + (rng() * 2 - 1) * CROWD.round;
      const d = CROWD.near + rng() * (CROWD.far - CROWD.near);
      const at = new THREE.Vector3(
        spot.x + Math.cos(a) * d,
        0,
        spot.z + Math.sin(a) * d,
      );
      if (placed.some(p => p.distanceTo(at) < CROWD.apart * FROG.scale)) {
        continue;
      }
      at.y = topAt(bank, Math.hypot(at.x - bank.x, at.z - bank.z));
      placed.push(at);
      const frog = new Frog(
        CROWD.skins[placed.length % CROWD.skins.length],
        true,
      );
      frog.root.scale.setScalar(FROG.scale * (0.85 + rng() * 0.25));
      frog.root.position.copy(at);
      frog.root.rotation.y = Math.atan2(-(spot.x - at.x), -(spot.z - at.z));
      this.scene.add(frog.root);
      this.crowd.push({
        frog,
        at,
        phase: rng() * Math.PI * 2,
        rate: CROWD.hopsSlow + rng() * (CROWD.hopsFast - CROWD.hopsSlow),
      });
    }
  }

  /** Waiting, they sit and breathe; once you are across, they jump up and
   *  down, each at its own rate. */
  private cheer(): void {
    const cheering = this.state === "done";
    // Only once the frog is near enough to see them. From further off they
    // are specks on the far shore, and eighteen animated frogs drawn every
    // frame were the dearest thing in the picture.
    const bank = this.lake.islands[this.lake.islands.length - 1];
    const near =
      cheering ||
      Math.hypot(this.pos.x - bank.x, this.pos.z - bank.z) < CROWD.seenFrom;
    for (const one of this.crowd) {
      one.frog.root.visible = near;
      if (!near) {
        continue;
      }
      const beat = this.time * one.rate * Math.PI + one.phase;
      if (cheering) {
        // Up for the top half of each beat, crouched for the bottom half,
        // which is what jumping on the spot is.
        const up = Math.max(0, Math.sin(beat));
        const down = Math.max(0, -Math.sin(beat));
        one.frog.root.position.y = one.at.y + up * CROWD.hop;
        if (up > 0) {
          // How far through this leap: the top half of the beat, start to
          // end.
          const half = ((beat % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
          one.frog.fly(half / Math.PI);
        } else {
          one.frog.sit(down * 0.8);
        }
      } else {
        one.frog.root.position.y = one.at.y;
        one.frog.sit(0);
      }
      one.frog.update(this.lastDt);
    }
  }

  // ---- the otter --------------------------------------------------------

  private readonly otter = new Otter();
  /** What the otter is doing: not here, swimming in, the warning leap,
   *  closing in, leaping onto the island, going for the frog, eating it, or
   *  going away. */
  private otterPhase:
    | "away"
    | "coming"
    | "warning"
    | "closing"
    | "boarding"
    | "pouncing"
    | "eating"
    | "stalking"
    | "rounding"
    | "leaving" = "away";
  /** How long the frog has sat on this island, and how long until another
   *  otter may come. */
  private sat = 0;
  /** How long the frog may sit on this island before an otter comes for
   *  it anyway: a new random time in `OTTER.waits` every landing. */
  private patience = 0;
  /** How far across — as an island's `step`, so on either way across
   *  where it divides — an otter will turn up, and how long after the frog
   *  lands there: picked afresh for every game. */
  private otterAt: Array<{step: number; after: number; moved: number}> = [];
  /** The island it is after, and where on its edge it is headed. */
  private otterIsland = 0;
  /** How far across the island an otter first came for is, while it is
   *  stalking the frog; null when there is none after it. */
  private chaseFrom: number | null = null;
  private readonly otterEdge = new THREE.Vector3();
  /** How much further than the leap goes on its own the otter is carried
   *  across the island as it boards, and which way. */
  private readonly boardWay = new THREE.Vector3();
  private otterFor = 0;

  /** Swimming straight at the island, bobbing. */
  private swimAt(dt: number): void {
    const otter = this.otter.root;
    const toward = this.otterEdge.clone().sub(otter.position);
    toward.y = 0;
    toward.normalize();
    otter.position.addScaledVector(toward, OTTER.swims * dt);
    otter.position.y = Math.sin(this.time * 4) * 0.03;
  }

  /** Swimming on the way it faces, turning that to face the frog. */
  private swimToFrog(dt: number): void {
    const otter = this.otter.root;
    const want = Math.atan2(
      -(this.pos.x - otter.position.x),
      -(this.pos.z - otter.position.z),
    );
    const off = Math.atan2(
      Math.sin(want - otter.rotation.y),
      Math.cos(want - otter.rotation.y),
    );
    const most = OTTER.aims * dt;
    otter.rotation.y += Math.max(-most, Math.min(most, off));
    otter.position.x -= Math.sin(otter.rotation.y) * OTTER.swims * dt;
    otter.position.z -= Math.cos(otter.rotation.y) * OTTER.swims * dt;
    otter.position.y = Math.sin(this.time * 4) * 0.03;
    this.keepOutOfIslands(0.5, this.otterIsland);
  }

  /** How far the otter's head is from a point, across the water. */
  private headTo(p: THREE.Vector3): number {
    const head = this.otter.headAt(new THREE.Vector3());
    return Math.hypot(p.x - head.x, p.z - head.z);
  }

  /** How far out from the edge of the island it is after the otter's head
   *  is: negative once it is over the island. */
  private headFromEdge(): number {
    const island = this.lake.islands[this.otterIsland];
    const head = this.otter.headAt(new THREE.Vector3());
    const dx = head.x - island.x;
    const dz = head.z - island.z;
    return Math.hypot(dx, dz) - edgeAt(island, Math.atan2(dz, dx));
  }

  /** Whether the frog is still sitting on the island the otter is after. */
  private stillThere(): boolean {
    return (
      this.on === this.otterIsland &&
      (this.state === "ready" || this.state === "hop" || this.state === "slide")
    );
  }

  /** The otter, from turning up to going away again: see `OTTER`. */
  private watchForOtter(dt: number): void {
    if (this.state === "ready") {
      this.sat += dt;
    }
    const otter = this.otter;
    const head = new THREE.Vector3();
    switch (this.otterPhase) {
      case "away": {
        // One jumped clean over — off a toadstool — comes here instead.
        const here = this.lake.islands[this.on];
        for (const o of this.otterAt) {
          if (o.step < here.step && here.kind !== "far") {
            o.step = here.step;
          }
        }
        const due = this.otterAt.find(o => o.step === here.step);
        if (
          due &&
          this.state === "ready" &&
          this.sat >= due.after &&
          otter.ready
        ) {
          this.otterAt = this.otterAt.filter(o => o !== due);
          this.otterComes(this.on);
          return;
        }
        // Or one for a frog that has sat too long, wherever it is.
        if (
          this.state === "ready" &&
          this.sat >= this.patience &&
          here.kind !== "bank" &&
          here.kind !== "far" &&
          here.kind !== "toadstool" &&
          otter.ready
        ) {
          this.otterComes(this.on);
        }
        return;
      }
      case "coming": {
        if (!this.stillThere()) {
          this.lostFrog();
          return;
        }
        // Straight at the island, until it is a leap from landing in the
        // water a little way short of it: the second warning.
        this.swimAt(dt);
        if (
          this.headTo(this.otterEdge) <=
          OTTER.leapCarries * OTTER.length + OTTER.shortBy
        ) {
          otter.play("Leap");
          this.otterPhase = "warning";
        }
        return;
      }
      case "warning": {
        // Out of the water and back in, short of the island: all show, and
        // the last chance to go before it means it.
        if (otter.time >= OTTER.leapEnds) {
          if (this.stillThere()) {
            this.otterPhase = "closing";
          } else {
            this.lostFrog();
          }
        }
        return;
      }
      case "closing": {
        if (!this.stillThere()) {
          this.lostFrog();
          return;
        }
        // Swimming again once the warning leap is over: the rest of it
        // would carry it on, into the island.
        if (otter.playing !== "Swim" && otter.time >= OTTER.leapEnds) {
          otter.play("Swim", 0, true);
        }
        // Too near to leap up without going through the side of it: back
        // out a little first.
        if (this.headFromEdge() < OTTER.leapsFrom - 0.6) {
          const island = this.lake.islands[this.otterIsland];
          const out = new THREE.Vector3(
            otter.root.position.x - island.x,
            0,
            otter.root.position.z - island.z,
          ).normalize();
          otter.root.position.addScaledVector(out, OTTER.swims * dt);
          return;
        }
        // In, turning to face the frog, until it is a leap out from the
        // island, which is solid — and then the leap up onto it.
        if (this.headFromEdge() > OTTER.leapsFrom) {
          this.swimToFrog(dt);
          return;
        }
        // Already a leap out — waiting alongside, after a chase — but not
        // facing the frog: round to it on the spot first, or it leaps off
        // the way it was facing.
        const head2 = otter.headAt(head);
        const want = Math.atan2(
          -(this.pos.x - head2.x),
          -(this.pos.z - head2.z),
        );
        const off = Math.atan2(
          Math.sin(want - otter.root.rotation.y),
          Math.cos(want - otter.root.rotation.y),
        );
        if (Math.abs(off) > OTTER.leapsFacing) {
          const most = OTTER.stalkTurns * dt;
          otter.root.rotation.y += Math.max(-most, Math.min(most, off));
          otter.root.position.y = Math.sin(this.time * 4) * 0.03;
          return;
        }
        otter.play("Leap");
        // However much further than the leap goes on its own it has to go
        // to come down in front of the frog — or how much less, if the
        // frog is near this edge, as long as its hips still land on the
        // island. And never so far that its mouth comes down past the near
        // side of the frog, which is on top of it: hips over the rim of the
        // island, if that is what it takes.
        otter.headAt(head);
        this.boardWay.set(this.pos.x - head.x, 0, this.pos.z - head.z);
        const toFrog = this.boardWay.length();
        const further = Math.min(
          Math.max(
            toFrog - OTTER.standsOff - OTTER.boardMouth,
            this.headFromEdge() - OTTER.boardHips,
          ),
          toFrog - OTTER.bitesFrom - OTTER.boardMouth,
        );
        this.boardWay.normalize().multiplyScalar(further);
        this.otterPhase = "boarding";
        return;
      }
      case "boarding": {
        if (!this.stillThere()) {
          this.lostFrog();
          return;
        }
        // Up onto the island as it comes down out of the arc, and into the
        // pounce the moment it lands — not the rest of the leap, which is
        // the dive back into the water it would have been.
        const t = otter.time;
        const k = Math.min(1, dt / Math.max(0.05, OTTER.boardReaches - t));
        otter.root.position.y += (this.pos.y - otter.root.position.y) * k;
        if (t >= OTTER.boardReaches) {
          otter.root.position.addScaledVector(
            this.boardWay,
            dt / (OTTER.boardLands - OTTER.boardReaches),
          );
        }
        if (t >= OTTER.boardLands) {
          otter.root.position.y = this.pos.y;
          otter.play("PounceBite");
          this.otterPhase = "pouncing";
        }
        return;
      }
      case "pouncing": {
        if (!this.stillThere()) {
          this.lostFrog();
          return;
        }
        const t = otter.time;
        if (t >= OTTER.lungeFrom && t < OTTER.biteAt) {
          // Its jaws to the near side of the frog just as they close: the
          // lunge in the animation on its own does not quite reach.
          otter.mouthAt(head);
          const toward = new THREE.Vector3(
            this.pos.x - head.x,
            0,
            this.pos.z - head.z,
          );
          const gap = toward.length() - OTTER.bitesFrom;
          toward.normalize().multiplyScalar(gap);
          const k = Math.min(1, dt / (OTTER.biteAt - t));
          otter.root.position.x += toward.x * k;
          otter.root.position.z += toward.z * k;
          otter.root.position.y += (this.pos.y - otter.root.position.y) * k;
        }
        if (t >= OTTER.biteAt) {
          this.eaten();
        }
        return;
      }
      case "eating": {
        this.otterFor += dt;
        if (this.otterFor >= OTTER.chews) {
          // Caught: the whole lake again, from the start.
          this.restart();
          this.hud.say(t("Start again!"), 2);
        }
        return;
      }
      case "stalking": {
        // Alongside the frog through the water, until it has got away —
        // or until it sits down again, and then it comes for it.
        if (this.escaped()) {
          this.givesUp();
          return;
        }
        if (
          this.state === "ready" &&
          this.sat >= OTTER.follows &&
          this.lake.islands[this.on].kind !== "toadstool"
        ) {
          this.otterIsland = this.on;
          this.hud.say(t("It's after you! Jump again!"), 2.5);
          // From where it is, if there is room there to land in front of
          // the frog and no other island in the way; under, and up on a
          // side of the island where there is, if not.
          const island = this.lake.islands[this.on];
          const head = otter.headAt(new THREE.Vector3());
          const at = Math.atan2(head.z - island.z, head.x - island.x);
          const side = this.sideWithRoom(island);
          const straight =
            this.frogIn(island, at) >= this.roomNeeded() &&
            this.clearTo(head, this.pos, this.on);
          if (straight || side === null) {
            this.otterPhase = "closing";
          } else {
            this.otterSide = side;
            this.otterFor = 0;
            otter.play("Dive");
            this.otterPhase = "rounding";
          }
          return;
        }
        this.swimAlongside(dt);
        return;
      }
      case "rounding": {
        // Under, and up again on the side of the island with room, out of
        // leaping range of it, facing the frog. Under the water it can go
        // where it likes; round the islands it could not — they are too
        // close together for an animal its size.
        this.otterFor += dt;
        if (this.otterFor < OTTER.diveFor) {
          return;
        }
        if (!this.stillThere()) {
          this.otterIsland = this.on;
          otter.play("Swim", 0, true);
          this.otterPhase = "stalking";
          return;
        }
        const island = this.lake.islands[this.otterIsland];
        const a = this.otterSide;
        const r = edgeAt(island, a) + OTTER.leapsFrom + 0.5;
        otter.root.position.set(
          island.x + Math.cos(a) * r,
          0,
          island.z + Math.sin(a) * r,
        );
        otter.root.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
        otter.play("Swim", 0, true, true);
        this.otterPhase = "closing";
        return;
      }
      case "leaving": {
        // Round first, quickly but not in one frame, and then the dive.
        if (this.otterTurned < Math.PI) {
          const turn = Math.min(Math.PI - this.otterTurned, OTTER.turns * dt);
          otter.root.rotation.y += turn;
          this.otterTurned += turn;
          if (this.otterTurned >= Math.PI) {
            otter.play("Dive");
          }
          return;
        }
        this.otterFor += dt;
        // Back down into the water as it goes, if it was up on the island.
        otter.root.position.y +=
          (0 - otter.root.position.y) * Math.min(1, dt * 3);
        if (this.otterFor >= OTTER.diveFor) {
          if (this.thenStalk && !this.escaped()) {
            // Down off the island and up again in the water, after the
            // frog.
            otter.play("Swim", 0, true);
            otter.root.position.y = 0;
            this.keepOutOfIslands(0.5);
            this.otterPhase = "stalking";
            return;
          }
          if (this.thenStalk) {
            // Got away while it was diving: under, and gone.
            this.givesUp(false);
          }
          otter.root.visible = false;
          this.otterPhase = "away";
        }
        return;
      }
    }
  }

  /**
   * An otter turns up out in the lake and starts for the frog's island,
   * from a way round with open water to come in from — no other island in
   * its way and none of the shore — and as near in front of the frog as
   * that allows, so the warning is one you can see.
   */
  private otterComes(index: number): void {
    const island = this.lake.islands[index];
    let best = 0;
    let bestRoom = -Infinity;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const edge = edgeAt(island, a);
      let room = Infinity;
      for (let d = edge + 1; d <= edge + OTTER.startsOut; d += 1) {
        const x = island.x + Math.cos(a) * d;
        const z = island.z + Math.sin(a) * d;
        room = Math.min(room, toShore(this.lake.shore, x, z) - 3);
        if (this.inTheWayOf(index, x, z)) {
          room = -Infinity;
        }
      }
      // From somewhere the player can see it coming: in front of the frog
      // or off to the side, where the camera looks, and not from behind.
      const facing =
        -Math.sin(this.yaw) * Math.cos(a) - Math.cos(this.yaw) * Math.sin(a);
      // And only from a side with room on the island between the edge and
      // the frog for it to land in front of the frog, all of it on the
      // island — not across a frog sitting at the edge — unless no side
      // has that.
      const short = Math.max(0, this.roomNeeded() - this.frogIn(island, a));
      const score =
        room > 0
          ? Math.min(room, 10) + facing * 30 - (short > 0 ? 200 + short : 0)
          : -Infinity;
      if (score > bestRoom) {
        bestRoom = score;
        best = a;
      }
    }
    const edge = edgeAt(island, best);
    this.otterEdge.set(
      island.x + Math.cos(best) * edge,
      0,
      island.z + Math.sin(best) * edge,
    );
    const otter = this.otter;
    otter.root.position.set(
      island.x + Math.cos(best) * (edge + OTTER.startsOut),
      0,
      island.z + Math.sin(best) * (edge + OTTER.startsOut),
    );
    // Facing the island.
    otter.root.rotation.y = Math.atan2(Math.cos(best), Math.sin(best));
    otter.root.visible = true;
    otter.play("Swim", 0, true, true);
    this.otterIsland = index;
    this.otterPhase = "coming";
    if (this.chaseFrom === null) {
      this.chaseFrom = island.step;
      this.hud.say(t("An otter! Jump!"), 2.5);
    } else {
      this.hud.say(t("It's after you! Jump again!"), 2.5);
    }
  }

  /** Whether nothing but the island `except` lies between two points,
   *  with room for the otter's width. */
  private clearTo(
    from: THREE.Vector3,
    to: THREE.Vector3,
    except: number,
  ): boolean {
    const steps = Math.ceil(from.distanceTo(to) / 0.5);
    for (let k = 0; k <= steps; k++) {
      const x = from.x + ((to.x - from.x) * k) / steps;
      const z = from.z + ((to.z - from.z) * k) / steps;
      if (this.inTheWayOf(except, x, z)) {
        return false;
      }
    }
    return true;
  }

  /** How far in from the edge the frog has to be for the otter to land in
   *  front of it with all of itself on the island. */
  private roomNeeded(): number {
    return OTTER.standsOff + OTTER.boardMouth - OTTER.boardHips;
  }

  /** The way round an island to come at the frog from: with open water
   *  there to come from, and room on the island to land in front of the
   *  frog if there is any, and as much in the camera's sight as that
   *  allows. */
  private sideWithRoom(island: Island): number | null {
    const index = this.lake.islands.indexOf(island);
    let best: number | null = null;
    let bestScore = -Infinity;
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * Math.PI * 2;
      const from = edgeAt(island, a) + OTTER.leapsFrom + 0.5;
      const x = island.x + Math.cos(a) * from;
      const z = island.z + Math.sin(a) * from;
      if (
        this.inTheWayOf(index, x, z) ||
        toShore(this.lake.shore, x, z) < OTTER.clears * 2
      ) {
        continue;
      }
      const room = this.frogIn(island, a);
      const facing =
        -Math.sin(this.yaw) * Math.cos(a) - Math.cos(this.yaw) * Math.sin(a);
      const score = (room >= this.roomNeeded() ? 100 : room * 10) + facing * 5;
      if (score > bestScore) {
        bestScore = score;
        best = a;
      }
    }
    return best;
  }

  /** How far in from the edge of an island the frog is, coming in at it
   *  from the direction `a` round the island. */
  private frogIn(island: Island, a: number): number {
    const ux = Math.cos(a);
    const uz = Math.sin(a);
    let d = 0;
    while (d < island.r * 3) {
      const x = this.pos.x + ux * d;
      const z = this.pos.z + uz * d;
      if (!onIsland(island, x, z)) {
        break;
      }
      d += 0.1;
    }
    return d;
  }

  /** Any island but the one the otter is after, at a point. */
  private inTheWayOf(index: number, x: number, z: number): boolean {
    return this.lake.islands.some(
      (o, i) =>
        i !== index &&
        Math.hypot(x - o.x, z - o.z) <
          edgeAt(o, Math.atan2(z - o.z, x - o.x)) + 0.8,
    );
  }

  /** Away: turned round, a dive, and gone under. */
  private otterGoes(thenStalk = false): void {
    this.otterPhase = "leaving";
    this.otterFor = 0;
    this.otterTurned = 0;
    this.thenStalk = thenStalk;
  }
  /** Diving off the island to go after the frog, not to go away. */
  private thenStalk = false;

  /**
   * The frog has jumped away from it: after it, alongside through the
   * water — off the island and into the water first, if it is up on it.
   */
  private lostFrog(): void {
    if (this.otter.root.position.y > 0.1) {
      this.otterGoes(true);
      return;
    }
    this.otter.play("Swim", 0, true);
    this.otterPhase = "stalking";
  }

  /** Whether the frog has got far enough on from where the otter first
   *  came for it to have got away. */
  private escaped(): boolean {
    if (this.chaseFrom === null) {
      return true;
    }
    const here = this.lake.islands[this.on];
    return (
      this.state === "ready" &&
      (here.step - this.chaseFrom >= OTTER.escapeBy || here.kind === "far")
    );
  }

  /** Got away: the otter gives up and dives, and any otter waiting on an
   *  island the chase went past is gone too, or it would turn up at once. */
  private givesUp(dives = true): void {
    this.chaseFrom = null;
    const here = this.lake.islands[this.on].step;
    this.otterAt = this.otterAt.filter(o => o.step > here);
    this.hud.say(t("You got away!"), 2);
    if (dives) {
      this.otterGoes();
    }
  }

  /**
   * Swims to a little way off to one side of the frog and ahead of it —
   * whichever side it is on already — in the water, round any island in the way, and faces
   * the way it is going, or the way the frog faces once it is there.
   */
  private swimAlongside(dt: number): void {
    const otter = this.otter.root;
    const head = this.otter.headAt(new THREE.Vector3());
    // The way on across the lake, not the way the frog is turned: turning
    // to aim moves the camera, and an otter keeping to the camera's side
    // of the frog would swing round with it.
    const ahead = this.wayOn();
    const side =
      (head.x - this.pos.x) * -ahead.z + (head.z - this.pos.z) * ahead.x >= 0
        ? 1
        : -1;
    const target = new THREE.Vector3(
      this.pos.x -
        ahead.z * side * OTTER.alongside +
        ahead.x * OTTER.stalksAhead,
      0,
      this.pos.z +
        ahead.x * side * OTTER.alongside +
        ahead.z * OTTER.stalksAhead,
    );
    // In the water, and out of leaping range of the island the frog is on,
    // so that when it does come for it, it has a leap's room to come from.
    this.lake.islands.forEach((island, i) => {
      const room = i === this.on ? OTTER.leapsFrom + 0.4 : OTTER.clears;
      pushOut(target, island, room);
    });
    const to = new THREE.Vector3(target.x - head.x, 0, target.z - head.z);
    const far = to.length();
    const want =
      far > 0.5 ? Math.atan2(-to.x, -to.z) : Math.atan2(-ahead.x, -ahead.z);
    const off = Math.atan2(
      Math.sin(want - otter.rotation.y),
      Math.cos(want - otter.rotation.y),
    );
    const most = OTTER.stalkTurns * dt;
    otter.rotation.y += Math.max(-most, Math.min(most, off));
    const move = Math.min(far, OTTER.stalks * dt);
    if (far > 0.01) {
      otter.position.addScaledVector(to, move / far);
    }
    otter.position.y = Math.sin(this.time * 4) * 0.03;
    this.keepOutOfIslands(0.5);
  }

  /** Never inside an island — but `except`, the one it is about to leap
   *  onto — moved straight out, so it slides round. */
  private keepOutOfIslands(room: number, except = -1): void {
    const otter = this.otter.root;
    for (const [i, island] of this.lake.islands.entries()) {
      if (i === except) {
        continue;
      }
      for (const at of [
        otter.position,
        this.otter.headAt(new THREE.Vector3()),
      ]) {
        const was = at.clone();
        pushOut(at, island, room);
        otter.position.x += at.x - was.x;
        otter.position.z += at.z - was.z;
      }
    }
  }
  /** How far round it has turned on its way out, up to half a turn. */
  private otterTurned = 0;
  /** The way round the island the otter is going to come at the frog
   *  from, while it swims under to it. */
  private otterSide = 0;

  /** Caught: in the otter's mouth until it is time to start again. */
  private eaten(): void {
    this.state = "eaten";
    this.holding = false;
    this.charge = 0;
    this.otterPhase = "eating";
    this.otterFor = 0;
    this.splashAt(this.pos.x, this.pos.z, 0.5, false);
    this.hud.say(t("The otter got you!"), 2.5);
  }

  /**
   * Where the otters will be this game: four to nine of them, at steps
   * across picked at random — afresh every game, so it is never the same
   * island twice running — from `OTTER.from` on and never the far bank,
   * each a random moment after the frog lands there. A step and not an
   * island, so one comes whichever way the frog goes where the way divides.
   */
  private pickOtters(): Array<{step: number; after: number; moved: number}> {
    // Not right at the end, so one that has to move on has somewhere to go.
    const last = this.farStep() - 1 - OTTER.notLast;
    const many =
      OTTER.times[0] +
      Math.floor(Math.random() * (OTTER.times[1] - OTTER.times[0] + 1));
    const picked: Array<{step: number; after: number; moved: number}> = [];
    for (let tries = 0; picked.length < many && tries < 100; tries++) {
      const step =
        OTTER.from + Math.floor(Math.random() * (last - OTTER.from + 1));
      if (picked.some(o => Math.abs(o.step - step) < OTTER.apart)) {
        continue;
      }
      picked.push({step, after: this.otterPause(), moved: 0});
    }
    return picked;
  }

  /** How many jumps across the far bank is. */
  private farStep(): number {
    return this.lake.islands[this.lake.islands.length - 1].step;
  }

  private otterWait(): number {
    const [least, most] = OTTER.waits;
    return least + Math.random() * (most - least);
  }

  private otterPause(): number {
    const [least, most] = OTTER.pause;
    return least + Math.random() * (most - least);
  }

  /**
   * Off an otter's island before it turned up: it turns up further on
   * instead, so a frog that never stops still meets it.
   */
  private otterMovesOn(from: Island): void {
    const due = this.otterAt.find(o => o.step === from.step);
    if (!due || this.otterPhase !== "away") {
      return;
    }
    const last = this.farStep() - 1;
    const free: Array<number> = [];
    for (let step = from.step + 1; step <= last; step++) {
      if (!this.otterAt.some(o => o !== due && o.step === step)) {
        free.push(step);
      }
    }
    if (free.length === 0) {
      // Nowhere further on but the far bank: the very next island, then,
      // or none if this is the last.
      if (from.step + 1 <= last) {
        due.step = from.step + 1;
        due.moved++;
        due.after = 0;
      } else {
        this.otterAt = this.otterAt.filter(o => o !== due);
      }
      return;
    }
    due.step = free[Math.floor(Math.random() * Math.min(free.length, 4))];
    due.moved++;
    // A frog that never stops still meets it: moved on once, it comes the
    // moment the frog lands.
    due.after = 0;
  }

  /** Back to the near bank, with everything to take again. */
  private restart(): void {
    const bank = this.lake.islands[0];
    const next = this.lake.islands[1];
    // On the bank's edge nearest the first island, facing it.
    const toward = Math.atan2(next.z - bank.z, next.x - bank.x);
    const out = edgeAt(bank, toward) - 1.5;
    this.pos.set(
      bank.x + Math.cos(toward) * out,
      topAt(bank, out),
      bank.z + Math.sin(toward) * out,
    );
    this.vel.set(0, 0, 0);
    this.yaw = this.yawTo(next);
    this.faceYaw = null;
    this.state = "ready";
    this.on = 0;
    this.furthest = 0;
    this.points = 0;
    this.boosted = false;
    this.charge = 0;
    this.hop = null;
    this.slide = null;
    for (const float of this.floats.values()) {
      float.tip.set(0, 0);
      float.spin.set(0, 0);
      float.bob = 0;
      float.rise = 0;
    }
    this.hoops.forEach(resetHoop);
    for (const swarm of this.swarms) {
      swarm.caught = null;
    }
    this.prints.clear();
    this.hud.setPoints(0);
    this.hud.setAcross(0);
    this.hud.setEnd(false);
    this.sat = 0;
    this.patience = this.otterWait();
    this.otterAt = this.pickOtters();
    this.chaseFrom = null;
    this.otterPhase = "away";
    this.otter.root.visible = false;
    this.frog.root.visible = true;
    // Straight to its place behind the frog, not gliding there from
    // wherever it was: from the far bank, that was the whole lake.
    this.follow(1 / CAMERA.follows);
  }

  // ---- input ---------------------------------------------------------------

  /** Holding the right side of the screen, or the space bar, charges the
   *  jump; letting go jumps. The left side is the stick's. */
  private listen(): void {
    window.addEventListener("pointerdown", e => {
      if (this.holdingId !== null || e.clientX < window.innerWidth * 0.55) {
        return;
      }
      // Not a tap on a button: the sound switch is up in the right-hand
      // corner, inside the half of the screen that charges a jump.
      if ((e.target as HTMLElement).closest(".fj-again, .fj-sound, .fj-home")) {
        return;
      }
      this.holdingId = e.pointerId;
      this.holding = true;
    });
    const up = (e: PointerEvent): void => {
      if (e.pointerId === this.holdingId) {
        this.holdingId = null;
        this.letGo();
      }
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("keydown", e => {
      if (e.key === " ") {
        e.preventDefault();
        if (!e.repeat) {
          this.holding = true;
        }
      }
    });
    window.addEventListener("keyup", e => {
      if (e.key === " ") {
        this.letGo();
      }
    });
  }

  private letGo(): void {
    if (this.holding && this.state === "ready" && this.charge > 0) {
      this.jump(this.rangeFor(this.charge));
    }
    this.holding = false;
    this.charge = 0;
  }

  /**
   * How far a jump at a charge goes, from where the frog is.
   *
   * The frog stays wherever it lands, and the lake is laid out so the next
   * island is in reach of a full jump from anywhere up to `LAKE.settle` of
   * the way back from an island's middle. Sitting further back than that,
   * the jump reaches as much further as it is back, so a full one always
   * gets there.
   */
  private rangeFor(charge: number): number {
    const island = this.lake.islands[this.on];
    const ahead = this.forward();
    const behind = -(
      (this.pos.x - island.x) * ahead.x +
      (this.pos.z - island.z) * ahead.z
    );
    const back = Math.max(0, behind - island.r * LAKE.settle);
    const reach = reachFrom(island.kind, this.boosted) + back;
    return JUMP.near + (reach - JUMP.near) * charge;
  }

  // ---- the frog --------------------------------------------------------------

  private forward(): THREE.Vector3 {
    return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  /** Flat, from the island the frog is on to the next one — or from the
   *  one before, on the far bank. */
  private wayOn(): THREE.Vector3 {
    const islands = this.lake.islands;
    let from = islands[this.on];
    if (from.next.length === 0) {
      from = islands[islands.findIndex(i => i.next.includes(this.on))];
    }
    const to = islands[this.nextFrom(from)];
    return new THREE.Vector3(to.x - from.x, 0, to.z - from.z).normalize();
  }

  /** The way to face to look at an island's middle. */
  private yawTo(island: Island): number {
    return Math.atan2(-(island.x - this.pos.x), -(island.z - this.pos.z));
  }

  /** The launch for a jump of `range`: the speed that carries that far at
   *  `JUMP.angle`, landing as high as it left. */
  private launch(range: number): THREE.Vector3 {
    const speed = Math.sqrt((range * JUMP.gravity) / Math.sin(2 * JUMP.angle));
    const v = this.forward()
      .multiplyScalar(speed * Math.cos(JUMP.angle))
      .setY(speed * Math.sin(JUMP.angle));
    // Off a floating island that is still rocking, thrown with it: tipped
    // the way the island is tipped, past where the frog's weight holds it.
    // The forecast comes through here too, so the ring shows it.
    const float = this.floats.get(this.on);
    if (float) {
      const island = this.lake.islands[this.on];
      const thrown = float.tip
        .clone()
        .sub(
          new THREE.Vector2(
            this.pos.x - island.x,
            this.pos.z - island.z,
          ).multiplyScalar(WOBBLE.weight),
        );
      const angle = thrown.length() * WOBBLE.throws;
      if (angle > 1e-4) {
        v.applyAxisAngle(
          new THREE.Vector3(thrown.y, 0, -thrown.x).normalize(),
          angle,
        );
      }
    }
    return v;
  }

  /**
   * The floating islands, by index: how far each is tipped and toward
   * where, as a flat vector whose length is the angle; how fast that is
   * changing; how far it has bobbed down or up, and how fast. And what was
   * last shown — with its sway on nobody's account — for standing on.
   */
  private readonly floats = new Map<
    number,
    {
      mesh: THREE.Mesh;
      tip: THREE.Vector2;
      spin: THREE.Vector2;
      bob: number;
      rise: number;
      phase: number;
      shownTip: THREE.Vector2;
      shownBob: number;
    }
  >();

  /** Landing on a floating island rocks it: harder the further out from its
   *  middle, toward that side, a little the way the frog was going, and
   *  down into the water. */
  private rock(index: number, way: THREE.Vector3): void {
    const float = this.floats.get(index);
    if (!float) {
      return;
    }
    const island = this.lake.islands[index];
    float.spin.x +=
      (this.pos.x - island.x) * WOBBLE.kick + way.x * WOBBLE.pushes;
    float.spin.y +=
      (this.pos.z - island.z) * WOBBLE.kick + way.z * WOBBLE.pushes;
    float.rise -= WOBBLE.bobKick;
    this.splashAt(
      island.x + (this.pos.x - island.x) * 1.4,
      island.z + (this.pos.z - island.z) * 1.4,
      0.4,
      false,
    );
  }

  /** Each floating island on its springs, with the frog's weight on it if
   *  it is there, and shown so. */
  private stepFloats(dt: number): void {
    const t = this.time;
    for (const [i, float] of this.floats) {
      const island = this.lake.islands[i];
      const held = new THREE.Vector2();
      if (this.on === i && this.state !== "air" && this.state !== "swim") {
        held
          .set(this.pos.x - island.x, this.pos.z - island.z)
          .multiplyScalar(WOBBLE.weight);
      }
      const damp = 2 * WOBBLE.settles;
      float.spin.x +=
        (-WOBBLE.stiff * (float.tip.x - held.x) - damp * float.spin.x) * dt;
      float.spin.y +=
        (-WOBBLE.stiff * (float.tip.y - held.y) - damp * float.spin.y) * dt;
      float.tip.addScaledVector(float.spin, dt);
      const tipped = float.tip.length();
      if (tipped > WOBBLE.most) {
        // Stopped there, as if it had come up against the water: what was
        // carrying it further goes, and the rest of its rocking stays.
        const out = float.tip.clone().divideScalar(tipped);
        float.tip.multiplyScalar(WOBBLE.most / tipped);
        const going = float.spin.dot(out);
        if (going > 0) {
          float.spin.addScaledVector(out, -going);
        }
      }
      float.rise +=
        (-WOBBLE.bobStiff * float.bob - 2 * WOBBLE.bobSettles * float.rise) *
        dt;
      float.bob += float.rise * dt;
      float.shownTip.set(
        float.tip.x + WOBBLE.sways * Math.sin(t * 1.1 + float.phase),
        float.tip.y + WOBBLE.sways * Math.cos(t * 0.8 + float.phase * 1.3),
      );
      float.shownBob =
        float.bob + WOBBLE.sways * 1.5 * Math.sin(t * 1.4 + float.phase);
      const angle = float.shownTip.length();
      if (angle > 1e-5) {
        float.mesh.quaternion.setFromAxisAngle(
          new THREE.Vector3(float.shownTip.y, 0, -float.shownTip.x).normalize(),
          angle,
        );
      }
      float.mesh.position.y = float.shownBob;
    }
    // And the frog on one, riding it.
    if (this.state === "ready" && this.floats.has(this.on)) {
      this.pos.y = this.standAt(this.on, this.pos.x, this.pos.z);
    }
  }

  /** The height of an island's top at a point on it: lower toward the side
   *  a floating one is tipped to, and up and down as it bobs. */
  private standAt(index: number, x: number, z: number): number {
    const island = this.lake.islands[index];
    const y = topAt(island, Math.hypot(x - island.x, z - island.z));
    const float = this.floats.get(index);
    if (!float) {
      return y;
    }
    return (
      y +
      float.shownBob -
      (x - island.x) * float.shownTip.x -
      (z - island.z) * float.shownTip.y
    );
  }

  private jump(range: number): void {
    const island = this.lake.islands[this.on];
    if (island.kind === "mud") {
      footprints(this.prints, this.pos.x, this.pos.y, this.pos.z, this.yaw);
    }
    this.vel.copy(this.launch(range));
    this.boosted = false;
    this.state = "air";
    this.sat = 0;
    this.patience = this.otterWait();
    this.otterMovesOn(island);
    this.flying = 0;
    // Up and down to the height it left at; near enough for the legs.
    this.flightFor = (2 * this.vel.y) / JUMP.gravity;
  }

  /** What is under a point: the island and the height of what the frog
   *  would stand on there, or null over open water. With `grace`, an
   *  island whose edge is no further off than that counts too, at the
   *  height of its edge, and is marked `edge`. */
  private groundAt(
    x: number,
    z: number,
    grace = 0,
  ): {
    island: Island;
    index: number;
    y: number;
    cap: boolean;
    edge: boolean;
  } | null {
    const islands = this.lake.islands;
    for (let i = 0; i < islands.length; i++) {
      const island = islands[i];
      if (onCap(island, x, z)) {
        return {
          island,
          index: i,
          y: LAKE.top + TOADSTOOL.height,
          cap: true,
          edge: false,
        };
      }
      if (onIsland(island, x, z)) {
        const y = this.standAt(i, x, z);
        return {island, index: i, y, cap: false, edge: false};
      }
    }
    if (grace > 0) {
      for (let i = 0; i < islands.length; i++) {
        const island = islands[i];
        const a = Math.atan2(z - island.z, x - island.x);
        const edge = edgeAt(island, a);
        if (Math.hypot(x - island.x, z - island.z) < edge + grace) {
          const ex = island.x + Math.cos(a) * edge;
          const ez = island.z + Math.sin(a) * edge;
          const y = this.standAt(i, ex, ez);
          return {island, index: i, y, cap: false, edge: true};
        }
      }
    }
    return null;
  }

  /** One step of a body in flight, the same for the frog and for the
   *  forecast of where it will land. */
  private static fly(p: THREE.Vector3, v: THREE.Vector3): void {
    v.y -= JUMP.gravity * STEP;
    p.addScaledVector(v, STEP);
  }

  private stepAir(): void {
    const was = this.pos.clone();
    this.flying += STEP;
    Game.fly(this.pos, this.vel);
    this.through(was);
    if (this.vel.y >= 0) {
      return;
    }
    const ground = this.groundAt(this.pos.x, this.pos.z, JUMP.grace);
    if (ground && this.pos.y <= ground.y) {
      if (ground.edge) {
        // Just past the edge: onto it.
        const island = ground.island;
        const a = Math.atan2(this.pos.z - island.z, this.pos.x - island.x);
        const r = edgeAt(island, a) - JUMP.pulledIn;
        this.pos.x = island.x + Math.cos(a) * r;
        this.pos.z = island.z + Math.sin(a) * r;
      }
      this.land(ground.island, ground.index, ground.y, ground.cap);
    } else if (!ground && this.pos.y <= 0) {
      this.splash();
    } else if (
      !ground &&
      this.pos.y <= 1 &&
      toShore(this.lake.shore, this.pos.x, this.pos.z) < 1
    ) {
      // Come down on the land round the lake, which is not a place to be:
      // into the water at its edge instead, and swim back from there. Only
      // a jump straight off to the side from near a bank can get there.
      const shore = this.lake.shore;
      const a = Math.atan2(this.pos.z - shore.z, this.pos.x - shore.x);
      const r = Math.hypot(this.pos.x - shore.x, this.pos.z - shore.z);
      const k = (r + toShore(shore, this.pos.x, this.pos.z) - 1.5) / r;
      this.pos.set(
        shore.x + Math.cos(a) * r * k,
        0,
        shore.z + Math.sin(a) * r * k,
      );
      this.splash();
    }
  }

  /** Hoops and flies the frog went through on this step. */
  private through(was: THREE.Vector3): void {
    for (const hoop of this.hoops) {
      if (hoop.taken || hoop.mesh.position.distanceTo(this.pos) > 4) {
        continue;
      }
      const a = sideOf(hoop, was);
      const b = sideOf(hoop, this.pos);
      if (a < 0 !== b < 0) {
        const at = was.clone().lerp(this.pos, a / (a - b));
        // The middle of the frog, not its feet.
        at.y += 0.2 * FROG.scale;
        if (insideHoop(hoop, at)) {
          takeHoop(hoop);
          this.score(POINTS.hoop, t("Through the hoop!"));
        }
      }
    }
    for (const swarm of this.swarms) {
      if (swarm.caught !== null) {
        continue;
      }
      const middle = this.pos.clone().setY(this.pos.y + 0.2 * FROG.scale);
      if (middle.distanceTo(swarm.points.position) < FLIES.catches) {
        swarm.caught = 0;
        this.music.gulp();
        this.score(POINTS.flies, t("Yum, flies!"));
      }
    }
  }

  private score(points: number, why: string): void {
    this.points += points;
    this.hud.setPoints(this.points);
    this.hud.say(`+${points} ${why}`);
  }

  private land(island: Island, index: number, y: number, cap: boolean): void {
    // Whether this was a jump forwards: on to an island further across than
    // the one it left. Only then does it turn to face the next one by
    // itself; a frog the player has turned round and jumped back keeps
    // facing the way it was pointed.
    const onwards = island.step > this.lake.islands[this.on].step;
    const heading = this.yaw;
    const across = new THREE.Vector3(this.vel.x, 0, this.vel.z);
    this.pos.y = y;
    this.vel.set(0, 0, 0);
    this.frog.land();
    this.on = index;
    this.furthest = Math.max(this.furthest, island.step);
    this.hud.setAcross(this.furthest / this.farStep());
    if (island.kind === "far") {
      this.state = "done";
      this.hud.setEnd(true, this.points);
      return;
    }
    this.state = "ready";
    if (island.kind === "mud") {
      footprints(this.prints, this.pos.x, y, this.pos.z, this.yaw);
      this.hud.say(t("Muddy! Short jumps"));
    }
    if (island.kind === "wobbly") {
      this.rock(index, across.clone().normalize());
      this.hud.say(t("Wobbly! Wait for it"));
    }
    if (island.kind === "moss") {
      // On it goes, the way it was jumping, until it stops or goes in.
      const speed = Math.min(
        across.length() * MOSS.keeps,
        Math.sqrt(2 * MOSS.grip * MOSS.most),
      );
      this.slide = {
        way: across.normalize(),
        speed,
        spin: Math.random() < 0.5 ? -1 : 1,
        onwards,
        heading,
      };
      this.state = "slide";
      this.hud.say(t("Slippery!"));
      return;
    }
    if (island.kind === "toadstool") {
      if (cap) {
        this.boost();
      } else {
        // Off the ground and up onto the cap by itself: the toadstool is
        // the thing on this island, and missing the top of it should not
        // mean missing the boost.
        this.hopTo(
          new THREE.Vector3(island.x, LAKE.top + TOADSTOOL.height, island.z),
          0.5,
          1.4,
          () => this.boost(),
        );
        return;
      }
    }
    this.settle(onwards, heading, island);
  }

  /** Facing on, by itself, after a jump forwards — and saying so where the
   *  way divides; after one back, the way it was facing. */
  private settle(onwards: boolean, heading: number, island: Island): void {
    if (!onwards) {
      this.faceYaw = heading;
      return;
    }
    this.faceNext();
    if (island.next.length > 1) {
      this.hud.say(t("Two ways to go! Turn to choose"), 2.5);
    }
  }

  /** A slide on moss, while there is one. */
  private slide: {
    way: THREE.Vector3;
    speed: number;
    spin: number;
    onwards: boolean;
    heading: number;
  } | null = null;

  /** Sliding across a mossy island, slowing, and into the water if it
   *  goes off the edge. */
  private stepSlide(dt: number): void {
    const slide = this.slide;
    if (!slide) {
      this.state = "ready";
      return;
    }
    const island = this.lake.islands[this.on];
    const move = slide.speed * dt;
    slide.speed = Math.max(0, slide.speed - MOSS.grip * dt);
    this.pos.addScaledVector(slide.way, move);
    this.yaw += slide.spin * MOSS.spins * move;
    if (!onIsland(island, this.pos.x, this.pos.z)) {
      this.slide = null;
      this.splash();
      return;
    }
    this.pos.y = topAt(
      island,
      Math.hypot(this.pos.x - island.x, this.pos.z - island.z),
    );
    if (slide.speed <= 0) {
      this.slide = null;
      this.state = "ready";
      this.settle(slide.onwards, slide.heading, island);
    }
  }

  private boost(): void {
    this.boosted = true;
    this.state = "ready";
    this.hud.say(t("Boost! Jump two islands!"));
    this.faceNext();
  }

  /** Turns to face the next island — or the one after, off a toadstool,
   *  or between the two where the way divides — by itself; the stick is for
   *  fine aim. */
  private faceNext(): void {
    const here = this.lake.islands[this.on];
    if (here.next.length > 1 && !this.boosted) {
      // Where the way divides, between the two, so both are in sight and
      // which to take is the child's to choose.
      let x = 0;
      let z = 0;
      for (const i of here.next) {
        const yaw = this.yawTo(this.lake.islands[i]);
        x += Math.sin(yaw);
        z += Math.cos(yaw);
      }
      this.faceYaw = Math.atan2(x, z);
      return;
    }
    let next = here;
    for (let k = this.boosted ? 2 : 1; k > 0 && next.next.length > 0; k--) {
      next = this.lake.islands[this.nextFrom(next)];
    }
    this.faceYaw = this.yawTo(next);
  }

  /** The island after this one — where the way divides, whichever of the
   *  two is nearer the way the frog is facing, so it turns the least. */
  private nextFrom(island: Island): number {
    let best = island.next[0];
    let least = Infinity;
    for (const i of island.next) {
      let off = this.yawTo(this.lake.islands[i]) - this.yaw;
      off = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
      if (off < least) {
        least = off;
        best = i;
      }
    }
    return best;
  }

  /** A short scripted hop, for settling, getting out of the water and
   *  getting onto a toadstool. */
  private hopTo(
    to: THREE.Vector3,
    long: number,
    high: number,
    then: () => void,
  ): void {
    this.hop = {from: this.pos.clone(), to, t: 0, long, high, then};
    this.state = "hop";
  }

  private splash(): void {
    this.route = [];
    this.pos.y = -SWIM.sinks;
    this.vel.set(0, 0, 0);
    this.state = "swim";
    this.splashAt(this.pos.x, this.pos.z, 1);
    this.music.splash();
    this.hud.say(t("Splash!"));
    this.charge = 0;
  }

  /** Swimming back to the island it jumped from, to the nearest bit of its
   *  edge, and hopping out. */
  private stepSwim(dt: number): void {
    const island = this.lake.islands[this.on];
    const a = Math.atan2(this.pos.z - island.z, this.pos.x - island.x);
    const edge = edgeAt(island, a) * 1.05;
    const to = new THREE.Vector3(
      island.x + Math.cos(a) * edge,
      -SWIM.sinks,
      island.z + Math.sin(a) * edge,
    );
    const left = to.clone().sub(this.pos).setY(0);
    const d = left.length();
    if (d < 0.15) {
      const inside = edgeAt(island, a) * LAKE.settle * 0.6;
      const out = new THREE.Vector3(
        island.x + Math.cos(a) * inside,
        island.kind === "toadstool" ? 0 : topAt(island, inside),
        island.z + Math.sin(a) * inside,
      );
      if (island.kind === "toadstool") {
        // Straight back up onto the cap.
        out.set(island.x, LAKE.top + TOADSTOOL.height, island.z);
        this.hopTo(out, 0.5, 1.6, () => this.boost());
      } else {
        this.hopTo(out, 0.45, 0.8, () => {
          this.state = "ready";
          this.faceNext();
        });
      }
      return;
    }
    // Turned round to face the way home before it sets off, then along its
    // route round any island in the way: forwards the whole time, and only
    // ever as fast as it is facing the right way.
    const want = this.alongRoute();
    let turn = Math.atan2(-want.x, -want.z) - this.yaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const most = SWIM.turns * dt;
    this.yaw += Math.max(-most, Math.min(most, turn));
    const facing = this.forward();
    const lined = Math.max(0, Math.cos(turn)) ** 2;
    const step = Math.min(d, SWIM.speed * dt * lined);
    const next = this.pos.clone().addScaledVector(facing, step);
    // And never into one, whatever the steering does — but always out of
    // one: a frog that went in right beside an island starts inside the
    // margin round it, and refusing every stroke there left it stuck.
    const blocks = this.inTheWay(next.x, next.z);
    if (
      !blocks ||
      Math.hypot(next.x - blocks.x, next.z - blocks.z) >
        Math.hypot(this.pos.x - blocks.x, this.pos.z - blocks.z)
    ) {
      this.pos.copy(next);
    }
    this.pos.y = -SWIM.sinks + Math.sin(this.time * 6) * 0.02;
    if (step > 0) {
      // The V of the wake behind it, and now and then a few drops thrown
      // up by a stroke. Rings were what it left before, which is what a
      // thing bobbing on the spot leaves, not one going somewhere.
      this.wake.swim(this.pos.x, this.pos.z, facing, step / dt, dt);
      this.ripplesIn -= dt;
      if (this.ripplesIn <= 0) {
        this.ripplesIn = SWIM.strokes;
        this.splashAt(this.pos.x, this.pos.z, 0.3, false);
      }
    }
  }

  /** The way home through the water, planned when the frog goes in: the
   *  points still to swim to, the last of them at the edge of home. */
  private route: Array<THREE.Vector3> = [];

  /** Which way to swim now: at the next point of the route, planning one
   *  first if there is none. */
  private alongRoute(): THREE.Vector3 {
    if (this.route.length === 0) {
      this.route = this.planRoute();
    }
    while (
      this.route.length > 1 &&
      Math.hypot(this.route[0].x - this.pos.x, this.route[0].z - this.pos.z) <
        SWIM.reached
    ) {
      this.route.shift();
    }
    const next = this.route[0];
    return new THREE.Vector3(
      next.x - this.pos.x,
      0,
      next.z - this.pos.z,
    ).normalize();
  }

  /**
   * The way home through open water, round every island in the way.
   *
   * A search over a grid of the water round the frog and home, the cheapest
   * way through it from one to the other, where a square near an island
   * costs more the nearer it is and one on an island cannot be crossed at
   * all — so the route keeps `SWIM.clearance` of water between it and the
   * islands where there is room, and squeezes between two only where there
   * is not. Then pulled straight wherever a straight line will do, so the
   * frog swims a few long easy legs rather than a staircase of short ones.
   *
   * Planned once, when it goes in. Steering by what was in front of it each
   * moment got it stuck against an island it had fallen in beside.
   */
  private planRoute(): Array<THREE.Vector3> {
    const home = this.lake.islands[this.on];
    const a = Math.atan2(this.pos.z - home.z, this.pos.x - home.x);
    const end = new THREE.Vector3(
      home.x + Math.cos(a) * edgeAt(home, a) * 1.05,
      0,
      home.z + Math.sin(a) * edgeAt(home, a) * 1.05,
    );
    const cell = SWIM.cell;
    const pad = SWIM.around;
    const x0 = Math.min(this.pos.x, end.x) - pad;
    const z0 = Math.min(this.pos.z, end.z) - pad;
    const w = Math.ceil((Math.max(this.pos.x, end.x) + pad - x0) / cell);
    const h = Math.ceil((Math.max(this.pos.z, end.z) + pad - z0) / cell);
    const near = this.lake.islands.filter(
      o =>
        o.x > x0 - o.r * 1.3 &&
        o.x < x0 + w * cell + o.r * 1.3 &&
        o.z > z0 - o.r * 1.3 &&
        o.z < z0 + h * cell + o.r * 1.3,
    );
    // How much open water there is round each square: the distance to the
    // nearest island's edge. Home counts too, except right where the route
    // ends at it, or the way round home would cut across it.
    const gap = new Float32Array(w * h);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const x = x0 + (i + 0.5) * cell;
        const z = z0 + (j + 0.5) * cell;
        // The shore is solid too — except where the route ends, for the
        // two banks are on it.
        let least =
          Math.hypot(x - end.x, z - end.z) < 1.2
            ? Infinity
            : toShore(this.lake.shore, x, z);
        for (const o of near) {
          if (o === home && Math.hypot(x - end.x, z - end.z) < 1.2) {
            continue;
          }
          const d =
            Math.hypot(x - o.x, z - o.z) -
            edgeAt(o, Math.atan2(z - o.z, x - o.x));
          least = Math.min(least, d);
        }
        gap[j * w + i] = least;
      }
    }
    const at = (x: number, z: number): number =>
      Math.max(0, Math.min(h - 1, Math.floor((z - z0) / cell))) * w +
      Math.max(0, Math.min(w - 1, Math.floor((x - x0) / cell)));
    const from = at(this.pos.x, this.pos.z);
    const goal = at(end.x, end.z);
    const cost = new Float32Array(w * h).fill(Infinity);
    const came = new Int32Array(w * h).fill(-1);
    const open: Array<[number, number]> = [[0, from]];
    cost[from] = 0;
    const guess = (k: number): number =>
      Math.hypot(
        (k % w) - (goal % w),
        Math.floor(k / w) - Math.floor(goal / w),
      );
    while (open.length > 0) {
      // The cheapest open square: a plain scan, fine at this size.
      let best = 0;
      for (let k = 1; k < open.length; k++) {
        if (open[k][0] < open[best][0]) {
          best = k;
        }
      }
      const [, k] = open.splice(best, 1)[0];
      if (k === goal) {
        break;
      }
      const ki = k % w;
      const kj = Math.floor(k / w);
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const ni = ki + di;
          const nj = kj + dj;
          if (
            (di === 0 && dj === 0) ||
            ni < 0 ||
            nj < 0 ||
            ni >= w ||
            nj >= h
          ) {
            continue;
          }
          const n = nj * w + ni;
          // Too near an island it cannot go — except further from it than
          // it is, which is how it gets away from one it fell in beside.
          if (gap[n] < SWIM.edge && gap[n] <= gap[k] && n !== goal) {
            continue;
          }
          const tight = Math.max(0, SWIM.clearance - gap[n]) * SWIM.tight;
          const step = Math.hypot(di, dj) * (1 + tight);
          const c = cost[k] + step;
          if (c < cost[n]) {
            cost[n] = c;
            came[n] = k;
            open.push([c + guess(n), n]);
          }
        }
      }
    }
    // Back from home to the frog, then pulled straight where it can be.
    const squares: Array<THREE.Vector3> = [];
    for (let k = goal; k !== -1 && k !== from; k = came[k]) {
      squares.push(
        new THREE.Vector3(
          x0 + ((k % w) + 0.5) * cell,
          0,
          z0 + (Math.floor(k / w) + 0.5) * cell,
        ),
      );
    }
    if (came[goal] === -1) {
      // No way through at all, which the lake does not allow: straight home.
      return [end];
    }
    squares.reverse();
    squares[squares.length - 1] = end;
    const clear = (p: THREE.Vector3, q: THREE.Vector3): boolean => {
      const long = p.distanceTo(q);
      for (let t = 0; t <= long; t += cell * 0.5) {
        const x = p.x + ((q.x - p.x) * t) / long;
        const z = p.z + ((q.z - p.z) * t) / long;
        if (gap[at(x, z)] < SWIM.clearance * 0.7 && at(x, z) !== goal) {
          return false;
        }
      }
      return true;
    };
    const legs: Array<THREE.Vector3> = [];
    let from3 = this.pos.clone();
    let i = 0;
    while (i < squares.length) {
      let far = i;
      for (let k = squares.length - 1; k > i; k--) {
        if (clear(from3, squares[k])) {
          far = k;
          break;
        }
      }
      legs.push(squares[far]);
      from3 = squares[far];
      i = far + 1;
    }
    return legs;
  }

  /** An island other than the one being swum back to, at a point, or
   *  null: what the frog would swim into. */
  private inTheWay(x: number, z: number): Island | null {
    const home = this.lake.islands[this.on];
    for (const island of this.lake.islands) {
      if (island === home) {
        continue;
      }
      const a = Math.atan2(z - island.z, x - island.x);
      const d = Math.hypot(x - island.x, z - island.z);
      if (d < edgeAt(island, a) * 1.05) {
        return island;
      }
    }
    return null;
  }

  private stepHop(dt: number): void {
    const hop = this.hop;
    if (!hop) {
      return;
    }
    // Facing the way it is going before it goes: a hop backwards, or off
    // to the side, is turned into first.
    if (hop.t === 0) {
      const dx = hop.to.x - hop.from.x;
      const dz = hop.to.z - hop.from.z;
      if (Math.hypot(dx, dz) > 0.2) {
        let turn = Math.atan2(-dx, -dz) - this.yaw;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        if (Math.abs(turn) > 0.05) {
          const most = SWIM.turns * 2 * dt;
          this.yaw += Math.max(-most, Math.min(most, turn));
          return;
        }
      }
    }
    hop.t = Math.min(1, hop.t + dt / hop.long);
    this.pos.lerpVectors(hop.from, hop.to, hop.t);
    this.pos.y += Math.sin(hop.t * Math.PI) * hop.high;
    if (hop.t >= 1) {
      this.hop = null;
      hop.then();
    }
  }

  // ---- each frame --------------------------------------------------------------

  private lastDt = 0;

  /** How long frames have been taking lately, and how many in that time:
   *  see `adapt`. */
  private frameTime = 0;
  private frames = 0;

  /**
   * Draws at a lower resolution on a device that is struggling, and goes
   * back up when it has room.
   *
   * The picture is drawn at up to twice the screen's pixels across, for a
   * sharp screen; drawing at fewer was measured the biggest single saving
   * there is, and a little softness is far better than a stutter. Judged
   * once a second from how long frames are actually taking.
   */
  private adapt(dt: number): void {
    this.frameTime += dt;
    this.frames++;
    if (this.frameTime < 1) {
      return;
    }
    const each = this.frameTime / this.frames;
    this.frameTime = 0;
    this.frames = 0;
    const now = this.renderer.getPixelRatio();
    const most = Math.min(window.devicePixelRatio, RESOLUTION.most);
    let next = now;
    if (each > RESOLUTION.slow && now > RESOLUTION.least) {
      next = Math.max(RESOLUTION.least, now - RESOLUTION.step);
    } else if (each < RESOLUTION.quick && now < most) {
      next = Math.min(most, now + RESOLUTION.step);
    }
    if (next !== now) {
      this.renderer.setPixelRatio(next);
      this.resize();
    }
  }

  private frame(dt: number): void {
    this.adapt(dt);
    this.time += dt;
    this.lastDt = dt;
    this.behind += dt;
    while (this.behind >= STEP) {
      this.behind -= STEP;
      if (this.state === "air") {
        this.stepAir();
      }
    }
    this.stepFloats(dt);
    if (this.state === "slide") {
      this.stepSlide(dt);
    } else if (this.state === "swim") {
      this.stepSwim(dt);
    } else if (this.state === "hop") {
      this.stepHop(dt);
    } else if (this.state === "ready") {
      this.stepReady(dt);
    }

    for (const swarm of this.swarms) {
      buzz(swarm, this.time, dt);
    }
    for (const hoop of this.hoops) {
      // A slow turn of the light on it, not of the hoop: it must stay
      // facing the way across or it is no longer a thing to jump through.
      hoop.mesh.rotation.z = this.time * 0.4;
    }
    this.stepSplashes(dt);
    this.wake.update(dt);
    this.scenery.update(dt);
    this.hud.update(dt);
    this.hud.setCharge(this.state === "ready" ? this.charge : 0, this.boosted);

    this.frog.root.position.copy(this.pos);
    this.frog.root.rotation.set(0, this.yaw, 0);
    if (this.state === "air") {
      this.frog.fly(this.flying / this.flightFor);
    } else if (this.state === "hop" && this.hop) {
      this.frog.fly(this.hop.t);
    } else if (this.state === "swim") {
      this.frog.swim();
    } else {
      this.frog.sit(this.state === "ready" ? this.charge : 0);
    }
    this.frog.update(dt);
    this.cheer();
    this.watchForOtter(dt);
    this.otter.update(dt);
    this.held();
    this.forecast();
    this.shadowUnder();
    this.follow(dt);
    this.renderer.render(this.scene, this.camera);
  }

  private stepReady(dt: number): void {
    // Nothing to jump with until the frog has loaded.
    if (this.holding && this.frog.ready) {
      this.charge = Math.min(1, this.charge + dt / JUMP.chargeFor);
    }
    const turn = this.stick.x;
    if (Math.abs(turn) > 0.05) {
      this.faceYaw = null;
      this.yaw -= turn * TURN.speed * dt;
    } else if (this.faceYaw !== null) {
      let d = this.faceYaw - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, TURN.faces * dt);
    }
  }

  /** The ring where the jump being charged will land, and the dots along
   *  the way there, worked out with the same steps the frog will take. */
  private forecast(): void {
    const show = this.state === "ready" && this.charge > 0;
    this.marker.visible = show;
    this.dots.visible = show;
    if (!show) {
      return;
    }
    const p = this.pos.clone();
    const v = this.launch(this.rangeFor(this.charge));
    const path: Array<THREE.Vector3> = [];
    let landed: ReturnType<Game["groundAt"]> = null;
    for (let i = 0; i < 2000; i++) {
      Game.fly(p, v);
      path.push(p.clone());
      if (v.y < 0) {
        landed = this.groundAt(p.x, p.z, JUMP.grace);
        if (landed && p.y <= landed.y) {
          p.y = landed.y;
          break;
        }
        if (!landed && p.y <= 0) {
          p.y = 0;
          break;
        }
      }
    }
    this.marker.position.set(p.x, p.y + 0.03, p.z);
    (this.marker.material as THREE.MeshBasicMaterial).color.setHex(
      landed ? (landed.cap ? 0xffcf3a : 0x8fe36b) : 0xffffff,
    );
    const m = new THREE.Matrix4();
    const count = this.dots.count;
    for (let i = 0; i < count; i++) {
      const at = path[Math.floor(((i + 1) / (count + 1)) * path.length)];
      m.makeTranslation(at.x, at.y + 0.2 * FROG.scale, at.z);
      this.dots.setMatrixAt(i, m);
    }
    this.dots.instanceMatrix.needsUpdate = true;
  }

  /** A soft dark patch on the water under the frog while it flies over it:
   *  the water does not take the sun's shadows, and a frog with no shadow
   *  under it has no height you can judge. */
  /**
   * A caught frog in the otter's jaws, across them by its middle with its
   * legs hanging, going wherever its head goes as it chews. After the otter
   * has moved for the frame, or the frog trails its mouth by one.
   */
  private held(): void {
    if (this.state !== "eaten") {
      return;
    }
    const mouth = this.otter.mouthAt(new THREE.Vector3());
    const yaw = this.otter.root.rotation.y;
    this.frog.root.position.set(
      mouth.x - Math.sin(yaw) * OTTER.holdsAhead,
      mouth.y - OTTER.holdsAt,
      mouth.z - Math.cos(yaw) * OTTER.holdsAhead,
    );
    this.frog.root.rotation.set(0, yaw + Math.PI / 2, OTTER.holdTips);
    this.frog.fly(0.45);
  }

  private shadowUnder(): void {
    const over = this.groundAt(this.pos.x, this.pos.z);
    const flying = this.state === "air" || this.state === "hop";
    this.blob.visible = flying && !over;
    if (this.blob.visible) {
      const high = Math.max(0, this.pos.y);
      this.blob.position.set(this.pos.x, 0.02, this.pos.z);
      this.blob.scale.setScalar(FROG.scale * (1 + high * 0.08));
      (this.blob.material as THREE.MeshBasicMaterial).opacity = Math.max(
        0.08,
        0.3 - high * 0.03,
      );
    }
    // The sun's shadows only cover a box round the frog, so the box goes
    // with it.
    const sun = this.scenery.sun;
    sun.target.position.copy(this.pos);
    sun.position.copy(this.pos).add(sun.userData.toSun as THREE.Vector3);
  }

  /** Behind the frog, looking past it to where it is going. */
  private follow(dt: number): void {
    const ahead = this.forward();
    const eye = this.pos
      .clone()
      .addScaledVector(ahead, -CAMERA.back)
      .setY(Math.max(this.pos.y, 0) + CAMERA.up);
    const look = this.pos
      .clone()
      .addScaledVector(ahead, CAMERA.ahead)
      .setY(Math.max(this.pos.y, 0) * 0.5 + 0.6);
    const k = Math.min(1, dt * CAMERA.follows);
    this.camera.position.lerp(eye, k);
    this.lookAt.lerp(look, k);
    this.camera.lookAt(this.lookAt);
  }
  private readonly lookAt = new THREE.Vector3(0, 0, -10);

  /** Rings spreading on the water, and drops thrown up: `size` 1 for the
   *  frog going in, smaller for it swimming. */
  private splashAt(x: number, z: number, size: number, rings = true): void {
    const spreading: Array<THREE.Mesh> = [];
    for (let k = 0; rings && k < 3; k++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.9, 1, 48),
        new THREE.MeshBasicMaterial({
          color: 0xe8f4f8,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.layers.set(UNREFLECTED);
      ring.position.set(x, 0.03, z);
      ring.userData.delay = k * 0.25;
      ring.userData.size = size;
      this.scene.add(ring);
      spreading.push(ring);
    }
    const many = Math.round(40 * size);
    const geometry = new THREE.BufferGeometry();
    const at = new Float32Array(many * 3);
    const speeds = new Float32Array(many * 3);
    for (let i = 0; i < many; i++) {
      at.set([x, 0.05, z], i * 3);
      const a = Math.random() * Math.PI * 2;
      const out = (0.6 + Math.random() * 1.6) * size;
      speeds.set(
        [
          Math.cos(a) * out,
          (2.5 + Math.random() * 3) * size,
          Math.sin(a) * out,
        ],
        i * 3,
      );
    }
    geometry.setAttribute("position", new THREE.BufferAttribute(at, 3));
    const drops = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        color: 0xdff0f5,
        size: 0.11,
        transparent: true,
        opacity: 0.9,
        map: droplet(),
        depthWrite: false,
      }),
    );
    drops.frustumCulled = false;
    drops.layers.set(UNREFLECTED);
    this.scene.add(drops);
    this.splashes.push({rings: spreading, drops, speeds, t: 0});
  }

  private stepSplashes(dt: number): void {
    for (let s = this.splashes.length - 1; s >= 0; s--) {
      const splash = this.splashes[s];
      splash.t += dt;
      for (const ring of splash.rings) {
        const t = Math.max(0, splash.t - ring.userData.delay);
        const size = ring.userData.size as number;
        ring.scale.setScalar(0.2 + t * 1.8 * size);
        (ring.material as THREE.MeshBasicMaterial).opacity =
          t > 0 ? Math.max(0, 0.7 - t * 0.5) : 0;
      }
      const at = splash.drops.geometry.getAttribute(
        "position",
      ) as THREE.BufferAttribute;
      for (let i = 0; i < at.count; i++) {
        splash.speeds[i * 3 + 1] -= JUMP.gravity * dt;
        const y = Math.max(-1, at.getY(i) + splash.speeds[i * 3 + 1] * dt);
        at.setXYZ(
          i,
          at.getX(i) + splash.speeds[i * 3] * dt,
          y,
          at.getZ(i) + splash.speeds[i * 3 + 2] * dt,
        );
      }
      at.needsUpdate = true;
      if (splash.t > 2.2) {
        for (const ring of splash.rings) {
          this.scene.remove(ring);
          ring.geometry.dispose();
        }
        this.scene.remove(splash.drops);
        splash.drops.geometry.dispose();
        this.splashes.splice(s, 1);
      }
    }
  }

  private resize = (): void => {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  };
}

let round: THREE.Texture | null = null;

/** A soft round drop, for the splash: points are square otherwise, and a
 *  splash of little squares is a splash of confetti. */
function droplet(): THREE.Texture {
  if (round) {
    return round;
  }
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const g = canvas.getContext("2d");
  if (g) {
    const glow = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    glow.addColorStop(0, "rgba(255,255,255,1)");
    glow.addColorStop(0.5, "rgba(255,255,255,0.8)");
    glow.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, 32, 32);
  }
  round = new THREE.CanvasTexture(canvas);
  return round;
}

/** Moves a point straight out from an island's middle until it is at least
 *  `room` out past its edge. */
function pushOut(at: THREE.Vector3, island: Island, room: number): void {
  const dx = at.x - island.x;
  const dz = at.z - island.z;
  const d = Math.hypot(dx, dz);
  const need = edgeAt(island, Math.atan2(dz, dx)) + room;
  if (d < need && d > 0.001) {
    at.x = island.x + (dx / d) * need;
    at.z = island.z + (dz / d) * need;
  }
}
