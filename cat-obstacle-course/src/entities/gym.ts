import * as THREE from "three";
import {SWEAT, TREADMILL} from "../config";
import {BELTS, LOFT, SWEATY} from "../world/house";
import {solid, type Solid} from "../world/kit";

type Pace = "slow" | "soon" | "fast";

const COLOURS: Record<Pace, number> = {
  slow: 0x4fbf5a,
  soon: 0xf2b52c,
  fast: 0xe0392c,
};
const FACES: Record<Pace, string> = {slow: "🐢", soon: "🐢", fast: "🐇"};

/** What it says on the front of the machine. */
function dial(pace: Pace): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 96;
  const g = canvas.getContext("2d");
  if (!g) {
    throw new Error("no 2d context for the running machine");
  }
  g.fillStyle = `#${COLOURS[pace].toString(16).padStart(6, "0")}`;
  g.fillRect(0, 0, 256, 96);
  g.font = "72px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(FACES[pace], 128, 52);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** Bars across each belt, which are what show it going round. */
const BARS = 8;

/**
 * The parts of the gym that do something: three running machines, side by side
 * and running the wrong way, and a floor that people have sweated on.
 */
export class Gym {
  readonly group = new THREE.Group();
  /** The belts, for standing on. */
  readonly solids: ReadonlyArray<Solid>;

  private readonly bars: THREE.InstancedMesh;
  private readonly screens: Array<THREE.MeshBasicMaterial> = [];
  private readonly dials: Record<Pace, THREE.Texture>;
  private readonly speeds: Array<number>;
  /** How far round each has gone. */
  private readonly round = [0, 0, 0];
  private time = 0;
  /** Seconds until the floor can have it again. */
  private spared = 0;
  private readonly grid = new THREE.Matrix4();
  private readonly tint = new THREE.Color();

  constructor() {
    const {d0, d1, top, w, xs} = BELTS;
    this.solids = xs.map(x => {
      const s = solid(x, (d0 + d1) / 2, w, d1 - d0, LOFT, LOFT + top);
      s.belt = 0;
      return s;
    });
    this.speeds = xs.map(() => TREADMILL.slow);
    this.dials = {slow: dial("slow"), soon: dial("soon"), fast: dial("fast")};

    const bar = new THREE.BoxGeometry(w - 0.5, 0.03, 0.2);
    this.bars = new THREE.InstancedMesh(
      bar,
      new THREE.MeshStandardMaterial({roughness: 0.7}),
      xs.length * BARS,
    );
    this.bars.receiveShadow = true;
    this.bars.frustumCulled = false;
    this.bars.setColorAt(0, this.tint);
    this.group.add(this.bars);
    for (const x of xs) {
      const material = new THREE.MeshBasicMaterial({map: this.dials.slow});
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(2.4, 0.9),
        material,
      );
      screen.position.set(x, LOFT + BELTS.screen, -d1 + 0.42);
      this.screens.push(material);
      this.group.add(screen);
    }

    const wet = new THREE.MeshStandardMaterial({
      color: 0xa9dcee,
      roughness: 0.04,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const flat = new THREE.CircleGeometry(1, 40);
    flat.rotateX(-Math.PI / 2);
    // A bit wavy round the edge, as anything spilt is.
    const at = flat.attributes.position;
    for (let i = 1; i < at.count; i++) {
      const a = Math.atan2(at.getZ(i), at.getX(i));
      const out = 1 + 0.05 * Math.sin(a * 3) + 0.04 * Math.sin(a * 5 + 1);
      at.setX(i, at.getX(i) * out);
      at.setZ(i, at.getZ(i) * out);
    }
    SWEATY.forEach(({x, d, w: across, long}, i) => {
      const pool = new THREE.Mesh(flat, wet);
      pool.scale.set(across / 2, 1, long / 2);
      // Each a hair higher than the last: some of them overlap.
      pool.position.set(x, LOFT + 0.03 + i * 0.003, -d);
      pool.receiveShadow = true;
      pool.renderOrder = 2;
      this.group.add(pool);
    });
    const drops = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.07, 8, 5),
      wet,
      SWEATY.length * 3,
    );
    for (let i = 0; i < SWEATY.length * 3; i++) {
      const {x, d, w: across, long} = SWEATY[Math.floor(i / 3)];
      const a = i * 2.4;
      this.grid.makeScale(1, 0.4, 1);
      this.grid.setPosition(
        Math.max(-6.7, Math.min(6.7, x + Math.cos(a) * (across / 2 + 0.2))),
        LOFT + 0.03,
        -d + Math.sin(a) * (long / 2 + 0.15),
      );
      drops.setMatrixAt(i, this.grid);
    }
    this.group.add(drops);
    this.reset();
  }

  reset(): void {
    this.time = this.spared = 0;
    this.update(0);
  }

  private pace(i: number): Pace {
    const {slowly, warning, quickly} = TREADMILL;
    const lap = slowly + quickly;
    const t = (this.time + (i * lap) / BELTS.xs.length) % lap;
    return t > slowly ? "fast" : t > slowly - warning ? "soon" : "slow";
  }

  update(dt: number): void {
    this.time += dt;
    this.spared = Math.max(0, this.spared - dt);
    this.solids.forEach((s, i) => {
      const want = this.pace(i) === "fast" ? TREADMILL.fast : TREADMILL.slow;
      const step = TREADMILL.picksUp * dt;
      const off = want - this.speeds[i];
      this.speeds[i] += Math.max(-step, Math.min(step, off));
      s.belt = this.speeds[i];
      this.round[i] += this.speeds[i] * dt;
    });
  }

  /** Paws gone from under it: running, and on a wet bit. */
  slips(at: THREE.Vector3, speed: number, grounded: boolean): boolean {
    if (
      !grounded ||
      this.spared > 0 ||
      speed < SWEAT.careful ||
      Math.abs(at.y - LOFT) > 0.1
    ) {
      return false;
    }
    const on = SWEATY.some(
      ({x, d, w, long}) =>
        Math.hypot((at.x - x) / (w / 2), (at.z + d) / (long / 2)) < SWEAT.edge,
    );
    if (on) {
      this.spared = SWEAT.down + SWEAT.spared;
    }
    return on;
  }

  render(): void {
    if (!this.group.visible) {
      return;
    }
    const {d0, d1, top, xs} = BELTS;
    const long = d1 - d0 - 0.3;
    xs.forEach((x, i) => {
      const pace = this.pace(i);
      this.screens[i].map = this.dials[pace];
      this.tint.setHex(COLOURS[pace]);
      for (let b = 0; b < BARS; b++) {
        const along = ((b / BARS) * long + this.round[i]) % long;
        this.grid.makeTranslation(x, LOFT + top, -d1 + 0.15 + along);
        this.bars.setMatrixAt(i * BARS + b, this.grid);
        this.bars.setColorAt(i * BARS + b, this.tint);
      }
    });
    this.bars.instanceMatrix.needsUpdate = true;
    this.bars.instanceColor!.needsUpdate = true;
  }
}
