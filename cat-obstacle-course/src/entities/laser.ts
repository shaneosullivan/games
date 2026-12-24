import * as THREE from "three";
import {HOUSE, LASER} from "../config";
import {PALETTE as C, surface} from "../render/materials";
import {LAUNDRY, TOP} from "../world/house";
import {Kit, type Solid} from "../world/kit";

/** Where the dot stops, in the order it goes round them. It lies flat on the
 *  floor, so every step from one to the next goes between the baskets. */
const STOPS: ReadonlyArray<readonly [number, number]> = [
  [2.6, 14.4],
  [2.4, 17.2],
  [-2.4, 17.3],
  [-2.6, 21],
  [-2.2, 23.4],
  [2.2, 23.5],
  [2.6, 20.5],
  [2.5, 17.2],
  [-2.3, 17.1],
  [-2.2, 14.4],
  [-2, 11.8],
  [2.4, 11.9],
];

function glow(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const g = canvas.getContext("2d");
  if (!g) {
    throw new Error("no 2d context for a dot");
  }
  const shade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  shade.addColorStop(0, "#ffffff");
  shade.addColorStop(0.16, "#ff8a7a");
  shade.addColorStop(0.3, "#ff1a1a");
  shade.addColorStop(0.42, "rgba(255, 20, 20, 0.55)");
  shade.addColorStop(1, "rgba(255, 20, 20, 0)");
  g.fillStyle = shade;
  g.fillRect(0, 0, 128, 128);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** The red dot, and the door that it opens. */
export class Laser {
  readonly group = new THREE.Group();
  caught = false;
  private readonly dot: THREE.Mesh;
  private readonly door = new THREE.Group();
  private readonly at = new THREE.Vector3();
  private readonly top: number;
  private stop = 0;
  private waited = 0;
  private open = 0;
  /** Times it has been whisked away from under the cat's nose. */
  private dodged = 0;
  private darting = false;
  /** Seconds until it is worth saying again that the door is shut. */
  private quiet = 0;

  constructor(private readonly shut: Solid) {
    this.top = shut.y1;
    const geo = new THREE.PlaneGeometry(LASER.size, LASER.size);
    geo.rotateX(-Math.PI / 2);
    this.dot = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        map: glow(),
        transparent: true,
        depthWrite: false,
      }),
    );
    // Over the floor's painted shadows, and the cat's own.
    this.dot.renderOrder = 4;

    const {doorWidth: w, doorHeight: h} = HOUSE;
    const k = new Kit();
    // From its hinges, on the left.
    k.of("paint").box(w / 2, 0, 0.03, w - 0.06, 0.2, h - 0.08, C.teal, 0.04);
    for (const y of [0.35, 1.95]) {
      k.box(w / 2, -0.1, y, w - 0.7, 0.06, 1.3, 0x8bd6d0, 0.05);
    }
    k.of("gloss").ball(w - 0.35, -0.2, 1.72, 0.12, 0.12, 0.12, C.gold);
    // What it wants, for anyone who cannot read yet.
    k.ball(w / 2, -0.13, 2.6, 0.36, 0.05, 0.36, C.white);
    k.ball(w / 2, -0.16, 2.6, 0.2, 0.05, 0.2, 0xff2a22);
    this.door.add(k.mesh(surface()));
    this.door.position.set(LAUNDRY.doorX - w / 2, TOP, -LAUNDRY.d1);
    this.group.add(this.dot, this.door);
    this.reset();
  }

  reset(): void {
    this.caught = false;
    this.stop = this.dodged = 0;
    this.darting = false;
    this.waited = this.open = this.quiet = 0;
    this.shut.y0 = TOP;
    this.shut.y1 = this.top;
    const [x, along] = STOPS[0];
    this.at.set(x, TOP, -LAUNDRY.d0 - along);
  }

  update(dt: number, cat: THREE.Vector3): "caught" | "shut" | null {
    const d = -cat.z;
    this.quiet = Math.max(0, this.quiet - dt);
    if (this.caught || d < LAUNDRY.d0 || d > LAUNDRY.d1) {
      return null;
    }
    const near = Math.hypot(cat.x - this.at.x, cat.z - this.at.z);
    if (!this.darting && this.dodged < LASER.dodges && near < LASER.shy) {
      this.dodged++;
      this.darting = true;
      this.waited = 0;
      this.stop = (this.stop + 1) % STOPS.length;
    }
    const [x, along] = STOPS[this.stop];
    const dx = x - this.at.x;
    const dz = -LAUNDRY.d0 - along - this.at.z;
    const far = Math.hypot(dx, dz);
    const go = (this.darting ? LASER.darts : LASER.speed) * dt;
    if (far > go) {
      this.at.x += (dx / far) * go;
      this.at.z += (dz / far) * go;
    } else {
      this.darting = false;
      this.waited += dt;
      if (this.waited > LASER.waits) {
        this.waited = 0;
        this.stop = (this.stop + 1) % STOPS.length;
      }
    }
    const off = Math.hypot(cat.x - this.at.x, cat.z - this.at.z);
    if (!this.darting && off < LASER.paw && cat.y < TOP + 0.4) {
      this.caught = true;
      // Out of everybody's way, as far down as anything goes.
      this.shut.y0 = this.shut.y1 = -99;
      return "caught";
    }
    const {doorX, d1} = LAUNDRY;
    if (this.quiet === 0 && d > d1 - 0.8 && Math.abs(cat.x - doorX) < 1.4) {
      this.quiet = 5;
      return "shut";
    }
    return null;
  }

  /** For the cat to look at. It cannot help it. */
  nearest(cat: THREE.Vector3): THREE.Vector3 | null {
    const d = -cat.z;
    return !this.caught && d > LAUNDRY.d0 && d < LAUNDRY.d1 ? this.at : null;
  }

  render(dt: number, time: number): void {
    if (!this.group.visible) {
      return;
    }
    if (this.caught) {
      this.open = Math.min(1, this.open + dt / LASER.opens);
    }
    const t = this.open;
    this.door.rotation.y = LASER.swing * t * t * (3 - 2 * t);
    this.dot.visible = !this.caught;
    // Nobody can hold one quite still.
    this.dot.position.set(
      this.at.x + Math.sin(time * 17) * 0.05,
      TOP + 0.09,
      this.at.z + Math.cos(time * 13) * 0.05,
    );
    this.dot.scale.setScalar(1 + Math.sin(time * 9) * 0.08);
  }
}
