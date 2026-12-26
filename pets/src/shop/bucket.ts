import * as THREE from "three";
import {BUCKET} from "../config";
import {INK} from "./ink";
import {Kit} from "../render/kit";

const smooth = (a: number, b: number, t: number): number => {
  const u = THREE.MathUtils.clamp((t - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};

/** Water coming down: white streaks, and gaps between them. */
function streaks(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgb(120 215 250 / 55%)";
  g.fillRect(0, 0, 256, 256);
  g.lineCap = "round";
  for (let i = 0; i < 90; i++) {
    const x = (i * 97) % 256;
    const y = (i * 61) % 256;
    const long = 40 + ((i * 37) % 90);
    g.lineWidth = 3 + (i % 5) * 2;
    g.strokeStyle = i % 3 ? "rgb(255 255 255 / 75%)" : "rgb(40 150 220 / 60%)";
    // Twice, so that it joins up with itself.
    for (const up of [0, -256]) {
      g.beginPath();
      g.moveTo(x, y + up);
      g.lineTo(x, y + up + long);
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

/** A great big bucket that hangs over the bath, full to the brim. */
export class Bucket {
  readonly group = new THREE.Group();
  /** The bucket itself, which tips; what falls out of it does not. */
  private readonly pail: THREE.Object3D;
  private readonly brim: THREE.Mesh;
  private readonly fall: THREE.Mesh;
  private readonly streaks = streaks();
  /** Seconds since it was tipped. */
  private time: number = BUCKET.full;

  constructor() {
    const {wide: r, tall} = BUCKET;
    const k = new Kit().of("shiny");
    const side = new THREE.LatheGeometry(
      [
        [0.001, 0],
        [0.74, 0],
        [0.98, 0.97],
        [1.06, 0.97],
        [1.06, 1.03],
        [0.95, 1.03],
        [0.72, 0.06],
        [0.001, 0.06],
      ].map(([x, y]) => new THREE.Vector2(x * r, (y - 0.5) * tall)),
      40,
    );
    k.add(side, INK.red);
    k.ring([0, tall * 0.12, 0], r * 0.9, r * 0.045, INK.yellow, Math.PI / 2);
    k.of("metal").ring([0, tall * 0.5, 0], r * 1.02, r * 0.045, INK.steel, 0);
    for (const s of [-1, 1]) {
      k.ball([s * r * 1.04, tall * 0.46, 0], r * 0.1, INK.steelDark);
    }
    this.pail = k.build();
    const water = new THREE.MeshStandardMaterial({
      color: 0x4fc3f0,
      roughness: 0.12,
    });
    this.brim = new THREE.Mesh(new THREE.CircleGeometry(1, 32), water);
    this.brim.rotation.x = -Math.PI / 2;
    this.pail.add(this.brim);

    // It comes down in one go, and spreads out as it does.
    const sheet = new THREE.CylinderGeometry(1, 1, 1, 40, 14, true);
    sheet.translate(0, -0.5, 0);
    const p = sheet.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const down = -p.getY(i);
      const frill = 0.1 * Math.sin(a * 5) + 0.07 * Math.sin(a * 11 + 2);
      // Narrow where it leaves the lip, and it bursts on the dog's back.
      const rough = (0.26 + 0.74 * Math.sqrt(down)) * (1 + frill * down);
      p.setY(i, -down - 0.05 * Math.sin(a * 7) * down);
      p.setX(i, p.getX(i) * rough);
      p.setZ(i, p.getZ(i) * rough);
    }
    sheet.computeVertexNormals();
    this.fall = new THREE.Mesh(
      sheet,
      new THREE.MeshBasicMaterial({
        map: this.streaks,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.group.add(this.pail, this.fall);
    this.group.visible = false;
    this.update(0, 1, 1);
  }

  get ready(): boolean {
    return this.time >= BUCKET.full;
  }

  /** Whether there is water coming down on the dog. */
  get pouring(): boolean {
    return this.time > BUCKET.tip && this.time < BUCKET.empty;
  }

  tip(): void {
    this.time = 0;
  }

  /** `far` is how far down the bath is, and `wide` how long the dog. */
  update(dt: number, far: number, wide: number): void {
    this.time += dt;
    const {time: t, pail, brim, fall} = this;
    const {tip, empty, full, wide: r, tall} = BUCKET;
    const over = smooth(0, tip, t) - smooth(empty, empty + 0.45, t);
    // Leaning out a little, so you can see that it is full.
    pail.rotation.set(0.5 * (1 - over), 0, over * 1.95);
    // Its lip is what has to be over the dog.
    pail.position.set(over * r * 1.1, over * tall * 0.2, 0);
    const left = 1 - smooth(tip * 0.7, empty, t) + smooth(empty + 0.4, full, t);
    const deep = THREE.MathUtils.clamp(left, 0, 1);
    brim.visible = deep > 0.03 && over < 0.75;
    brim.position.y = tall * (-0.4 + 0.84 * deep);
    brim.scale.setScalar(r * (0.75 + 0.2 * deep));
    fall.visible = t > tip * 0.8 && t < empty + 0.15;
    // Out of the lip and down; then the end of it follows.
    const front = smooth(tip * 0.8, tip + 0.18, t);
    const back = smooth(empty - 0.15, empty + 0.15, t);
    fall.position.y = -tall * 0.1 - far * back;
    const spread = 0.3 + 0.7 * front;
    fall.scale.set(
      Math.min(0.7, wide * 0.48) * spread,
      Math.max(0.001, far * (front - back)),
      0.44 * spread,
    );
    this.streaks.offset.y += dt * 2.6;
  }
}
