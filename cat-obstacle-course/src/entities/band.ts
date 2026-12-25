import * as THREE from "three";
import {CAT, TICK, TUNE} from "../config";
import {PALETTE as C, surface} from "../render/materials";
import {
  AMPS,
  CURTAIN,
  DRUMS,
  EAVES,
  KEYS,
  METRONOME,
  MUSIC_ROOM,
} from "../world/house";
import {Kit, solid, type Solid} from "../world/kit";

/** The keys. None of them is the colour of the floor. */
export const LIT = [0xe03540, 0x8a4fd8, 0x2f9e50, 0x2f7fd0];

const WHITE = new THREE.Color(0xffffff);

/** The music room: a metronome that ticks from side to side along the floor,
 *  drums that throw a cat, and a tune to copy before the curtain opens. */
export class Band {
  readonly group = new THREE.Group();
  readonly solids: ReadonlyArray<Solid>;
  onTick: (tock: boolean) => void = () => {};
  onDrum: (nth: number, at: THREE.Vector3) => void = () => {};
  onNote: (nth: number, at: THREE.Vector3) => void = () => {};
  /** How copying the tune is going. */
  onNews: (what: "listen" | "turn" | "right" | "wrong" | "open") => void =
    () => {};

  private readonly arm = new THREE.Group();
  private readonly weight: THREE.Mesh;
  private swung = 0;
  private side = 1;

  private readonly keys: Array<
    THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  > = [];
  private readonly beams: Array<
    THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  > = [];
  private readonly lit = KEYS.xs.map(() => 0);
  private tune: Array<number> = [];
  private round = 0;
  /** Which note it is up to: of being played, or of being copied. */
  private nth = 0;
  private stage: "idle" | "listen" | "turn" | "done" = "idle";
  private wait = 0;
  private on = -1;

  private readonly shut: Solid;
  private readonly drapes: Array<THREE.Mesh> = [];
  /** 0 across the room, 1 drawn back. */
  private drawn = 0;
  private readonly at = new THREE.Vector3();

  constructor() {
    // The arm lies along +z, back toward the way in, and turns about the hub.
    const k = new Kit();
    k.of("metal").box(
      0,
      -TICK.long / 2,
      TICK.low + 0.1,
      0.16,
      TICK.long,
      0.12,
      C.grey,
      0.04,
    );
    k.of("gloss").cylinder(0, 0, TICK.low - 0.02, 0.3, 0.36, C.red);
    k.ball(0, -TICK.long, TICK.low + 0.16, 0.22, 0.22, 0.22, C.red);
    this.arm.add(k.mesh(surface()));
    const w = new Kit();
    w.of("gloss").box(0, 0, TICK.low - 0.14, 0.8, 0.62, 0.6, C.gold, 0.08);
    this.weight = w.mesh(surface());
    this.weight.position.z = TICK.long * 0.62;
    this.arm.add(this.weight);
    this.arm.position.set(0, EAVES, -METRONOME.d);
    this.group.add(this.arm);

    // Four sides and no ends, gone to nothing at the top.
    const shaft = new THREE.CylinderGeometry(0.707, 0.707, 1, 4, 1, true);
    shaft.rotateY(Math.PI / 4);
    shaft.translate(0, 0.5, 0);
    const up = shaft.attributes.position;
    shaft.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(
        Array.from({length: up.count}, (_, i) => [
          1,
          1,
          1,
          up.getY(i) > 0.5 ? 0 : 1,
        ]).flat(),
        4,
      ),
    );
    shaft.scale(KEYS.w, 1, KEYS.long);
    KEYS.xs.forEach((x, i) => {
      const key = new Kit();
      key.of("gloss").box(0, 0, 0, KEYS.w, KEYS.long, 0.14, C.white, 0.05);
      const material = surface().clone();
      const mesh = key.mesh(material) as (typeof this.keys)[number];
      mesh.position.set(x, EAVES, -KEYS.d);
      this.keys.push(mesh);
      // Light going up from it, since a cat may be standing in the way.
      const beam = new THREE.Mesh(
        shaft,
        new THREE.MeshBasicMaterial({
          color: LIT[i],
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      beam.position.set(x, EAVES + 0.15, -KEYS.d);
      beam.renderOrder = 3;
      this.beams.push(beam);
      this.group.add(mesh, beam);
    });

    this.shut = solid(0, CURTAIN.d, 14, 0.5, EAVES, EAVES + CURTAIN.high);
    this.solids = [this.shut];
    // Velvet, in folds, hung from its outside edge.
    const many = 64;
    const cloth = new THREE.PlaneGeometry(7.05, CURTAIN.high - 0.15, many, 1);
    const p = cloth.attributes.position;
    for (let i = 0; i < p.count; i++) {
      p.setZ(i, Math.sin(p.getX(i) * 5.4) * 0.17);
    }
    cloth.computeVertexNormals();
    cloth.translate(3.52, CURTAIN.high / 2, 0);
    const velvet = new THREE.MeshStandardMaterial({
      color: 0xb3202e,
      roughness: 0.75,
      side: THREE.DoubleSide,
    });
    // The other half is the same the other way round, and not turned round, or
    // the light would be on the back of it.
    const other = cloth.clone().scale(-1, 1, 1);
    other.computeVertexNormals();
    for (const side of [-1, 1]) {
      const drape = new THREE.Mesh(side > 0 ? other : cloth, velvet);
      drape.position.set(side * 7, EAVES, -CURTAIN.d);
      drape.castShadow = drape.receiveShadow = true;
      this.drapes.push(drape);
      this.group.add(drape);
    }
    const rail = new Kit(EAVES);
    rail
      .of("metal")
      .box(0, CURTAIN.d, CURTAIN.high, 14, 0.16, 0.16, C.gold, 0.06);
    rail.of("cloth");
    for (let i = 0; i < 10; i++) {
      rail.ball(
        -6.3 + i * 1.4,
        CURTAIN.d - 0.12,
        CURTAIN.high - 0.2,
        0.74,
        0.5,
        0.12,
        0x8f1724,
      );
    }
    this.group.add(rail.mesh(surface()));
    this.reset();
  }

  reset(): void {
    this.lit.fill(0);
    this.round = this.nth = this.wait = this.drawn = 0;
    this.stage = "idle";
    this.on = -1;
    this.shut.y1 = EAVES + CURTAIN.high;
    this.tune = [];
    for (let i = 0; i < TUNE.rounds[TUNE.rounds.length - 1]; i++) {
      // Never the same one twice running: it would have to be got off first.
      const step = 1 + Math.floor(Math.random() * (LIT.length - 1));
      this.tune.push(
        i ? (this.tune[i - 1] + step) % LIT.length : step % LIT.length,
      );
    }
  }

  /** Which key is wanted next, if it is anybody's turn. */
  get wants(): number {
    return this.stage === "turn" ? this.tune[this.nth] : -1;
  }

  private swing(time: number): number {
    return TICK.wide * Math.sin((time / TICK.seconds) * Math.PI * 2);
  }

  /** What has hit the cat, if the metronome has. */
  metronome(time: number, cat: THREE.Vector3): THREE.Vector3 | null {
    this.swung = this.swing(time);
    const d = -cat.z;
    const near = d > MUSIC_ROOM.d0 - 2 && d < AMPS.d0;
    const side = Math.sign(this.swing(time) - this.swing(time - 1 / 60));
    if (side !== this.side) {
      this.side = side;
      if (near) {
        this.onTick(side > 0);
      }
    }
    if (!near || cat.y > EAVES + TICK.over) {
      return null;
    }
    // The nearest bit of the arm to it.
    const sin = Math.sin(this.swung);
    const cos = Math.cos(this.swung);
    const dz = cat.z + METRONOME.d;
    const along = Math.max(0, Math.min(TICK.long, cat.x * sin + dz * cos));
    this.at.set(along * sin, EAVES, -METRONOME.d + along * cos);
    const off = Math.hypot(cat.x - this.at.x, cat.z - this.at.z);
    return off < TICK.near ? this.at : null;
  }

  /** Up it goes again, off whichever drum it has come down on. */
  drums(cat: THREE.Vector3, down: boolean): boolean {
    const {xs, d, r, top} = DRUMS;
    if (!down || Math.abs(cat.y - EAVES - top) > 0.05) {
      return false;
    }
    const nth = xs.findIndex(
      x => Math.hypot(cat.x - x, cat.z + d) < r + CAT.half,
    );
    if (nth < 0) {
      return false;
    }
    this.onDrum(nth, cat);
    return true;
  }

  update(dt: number, cat: THREE.Vector3, down: boolean): void {
    this.lit.forEach((n, i) => {
      this.lit[i] = Math.max(0, n - dt / TUNE.glows);
    });
    if (this.stage === "done") {
      this.drawn = Math.min(1, this.drawn + dt / TUNE.opens);
      if (this.drawn > 0.6) {
        this.shut.y1 = this.shut.y0 - 1;
      }
    }
    const d = -cat.z;
    const here = d > AMPS.d2 - 0.4 && d < CURTAIN.d;
    if (!here) {
      if (this.stage !== "done") {
        this.stage = "idle";
      }
      this.on = -1;
      return;
    }
    const key = this.under(cat, down);
    const trod = key >= 0 && key !== this.on;
    this.on = key;
    if (this.stage === "done") {
      // It is still a piano.
      if (trod) {
        this.ring(key);
      }
      return;
    }
    this.wait -= dt;
    if (this.stage === "idle") {
      this.listen(TUNE.settles);
      return;
    }
    if (this.stage === "listen") {
      if (this.wait > 0) {
        return;
      }
      if (this.nth < TUNE.rounds[this.round]) {
        this.ring(this.tune[this.nth++]);
        this.wait = TUNE.beat;
        return;
      }
      this.stage = "turn";
      this.nth = 0;
      this.wait = TUNE.patience;
      this.onNews("turn");
      // It may be on the right one already. On a wrong one, it is let off.
      if (key === this.tune[0]) {
        this.tread(key);
      }
      return;
    }
    if (trod) {
      this.tread(key);
    } else if (this.wait < 0) {
      this.listen(TUNE.settles);
    }
  }

  private listen(after: number): void {
    this.stage = "listen";
    this.nth = 0;
    this.wait = after;
    this.onNews("listen");
  }

  private ring(key: number): void {
    this.lit[key] = 1;
    this.at.set(KEYS.xs[key], EAVES + 0.4, -KEYS.d);
    this.onNote(key, this.at);
  }

  private tread(key: number): void {
    this.ring(key);
    this.wait = TUNE.patience;
    if (key !== this.tune[this.nth]) {
      this.listen(TUNE.rests);
      this.onNews("wrong");
      return;
    }
    this.nth++;
    if (this.nth < TUNE.rounds[this.round]) {
      return;
    }
    this.round++;
    if (this.round === TUNE.rounds.length) {
      this.stage = "done";
      this.onNews("open");
    } else {
      this.listen(TUNE.rests);
      this.onNews("right");
    }
  }

  private under(cat: THREE.Vector3, down: boolean): number {
    if (!down || cat.y > EAVES + 0.3) {
      return -1;
    }
    if (Math.abs(-cat.z - KEYS.d) > KEYS.long / 2) {
      return -1;
    }
    return KEYS.xs.findIndex(x => Math.abs(cat.x - x) < KEYS.w / 2);
  }

  render(time: number): void {
    this.arm.rotation.y = this.swing(time);
    this.keys.forEach((key, i) => {
      const glow = this.lit[i];
      key.position.y = EAVES - glow * 0.05;
      key.material.color.setHex(LIT[i]).lerp(WHITE, glow * TUNE.bright);
      const beam = this.beams[i];
      beam.visible = glow > 0;
      beam.material.opacity = Math.min(1, glow * 1.6) * TUNE.beam;
      beam.scale.y = 0.6 + (1 - glow) * TUNE.high;
    });
    const t = this.drawn * this.drawn * (3 - 2 * this.drawn);
    for (const drape of this.drapes) {
      drape.scale.x = 1 - 0.84 * t;
      // Bunched up, so the folds get deeper.
      drape.scale.z = 1 + 1.2 * t;
    }
  }
}
