import * as THREE from "three";
import {DOG_EYE, DOG_JOINTS} from "./body";

/** Everything on the dog that is not fur: eyes, nose, mouth, tongue, collar. */
export class DogFace {
  readonly head = new THREE.Group();
  readonly jaw = new THREE.Group();
  readonly collar = new THREE.Group();

  private readonly lids: Array<THREE.Mesh> = [];
  private readonly eyes: Array<THREE.Mesh> = [];
  private readonly tongue: THREE.Mesh;
  private readonly tag: THREE.Mesh;

  /** `skin` is the dog it is for, so that the collar can be cut to fit. */
  constructor(skin: THREE.BufferGeometry) {
    const {x: ex, y: ey, z: ez, r} = DOG_EYE;
    const glass = new THREE.MeshPhysicalMaterial({
      map: eyeTexture(),
      roughness: 0.08,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      envMapIntensity: 1.4,
    });
    const lidMat = new THREE.MeshStandardMaterial({
      color: 0xa87440,
      roughness: 0.9,
      side: THREE.DoubleSide,
    });
    const ball = new THREE.SphereGeometry(r, 28, 20);
    const at = ball.attributes.position;
    for (let i = 0; i < at.count; i++) {
      ball.attributes.uv.setXY(
        i,
        0.5 + (at.getX(i) / r) * 0.5,
        0.5 + (at.getY(i) / r) * 0.5,
      );
    }
    const lidShape = new THREE.SphereGeometry(
      r * 1.07,
      24,
      10,
      0,
      Math.PI * 2,
      0,
      Math.PI / 2,
    );
    const inner = this.within(this.head, "head");
    for (const s of [-1, 1]) {
      const socket = new THREE.Group();
      socket.position.set(s * ex, ey, ez);
      // Tipped down at the outside: it is half of why a Labrador looks kind.
      socket.rotation.set(-0.05, s * 0.34, s * -0.14);
      const eye = new THREE.Mesh(ball, glass);
      const lid = new THREE.Mesh(lidShape, lidMat);
      const under = new THREE.Mesh(lidShape, lidMat);
      under.rotation.x = Math.PI + 0.86;
      socket.add(eye, lid, under);
      inner.add(socket);
      this.eyes.push(eye);
      this.lids.push(lid);
    }

    const leather = new THREE.MeshPhysicalMaterial({
      color: 0x1b1412,
      roughness: 0.42,
      clearcoat: 0.7,
      clearcoatRoughness: 0.3,
    });
    const pad = new THREE.SphereGeometry(1, 28, 20);
    const pp = pad.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      // Wider on top, and cut in at the bottom.
      pp.setX(i, pp.getX(i) * (0.78 + 0.22 * pp.getY(i)));
    }
    pad.scale(0.036, 0.0265, 0.025);
    pad.computeVertexNormals();
    const nose = new THREE.Mesh(pad, leather);
    nose.position.set(0, 0.823, 0.757);
    inner.add(nose);
    const black = new THREE.MeshStandardMaterial({color: 0x050303});
    for (const s of [-1, 1]) {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), black);
      nostril.scale.set(0.0095, 0.007, 0.006);
      nostril.position.set(s * 0.016, 0.8215, 0.7785);
      nostril.rotation.z = s * -0.5;
      inner.add(nostril);
    }
    // The crease from the nose down to the lip.
    const crease = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.0028, 0.03, 4, 8),
      new THREE.MeshStandardMaterial({color: 0x4a2e1e}),
    );
    crease.position.set(0, 0.785, 0.7505);
    crease.rotation.x = 0.12;
    inner.add(crease);

    const wet = this.within(this.jaw, "jaw");
    const mouth = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 12),
      new THREE.MeshStandardMaterial({color: 0x4a1518, roughness: 0.5}),
    );
    mouth.scale.set(0.034, 0.012, 0.07);
    mouth.position.set(0, 0.76, 0.66);
    wet.add(mouth);
    const lick = new THREE.SphereGeometry(1, 20, 14);
    lick.scale(0.024, 0.006, 0.062);
    // From its root, so that it can be put out.
    lick.translate(0, 0, 0.05);
    this.tongue = new THREE.Mesh(
      lick,
      new THREE.MeshPhysicalMaterial({
        color: 0xe0707a,
        roughness: 0.35,
        clearcoat: 0.6,
      }),
    );
    this.tongue.position.set(0, 0.756, 0.63);
    wet.add(this.tongue);

    const ring = this.within(this.collar, "neck");
    const fit = collar(skin);
    const band = new THREE.Mesh(
      fit.strap,
      new THREE.MeshPhysicalMaterial({
        color: 0xb3261e,
        side: THREE.DoubleSide,
        roughness: 0.5,
        clearcoat: 0.25,
      }),
    );
    band.castShadow = true;
    ring.add(band);
    const disc = new THREE.CylinderGeometry(0.026, 0.026, 0.006, 24);
    disc.rotateX(Math.PI / 2);
    disc.translate(0, -0.03, 0);
    this.tag = new THREE.Mesh(
      disc,
      new THREE.MeshStandardMaterial({
        color: 0xffc23d,
        metalness: 1,
        roughness: 0.25,
      }),
    );
    this.tag.position.copy(fit.front);
    ring.add(this.tag);
    this.set(0, 0, 0, 0, 0, 0);
  }

  /** A group in which things are placed where they are on the standing dog. */
  private within(outer: THREE.Group, joint: string): THREE.Group {
    const [x, y, z] = DOG_JOINTS[joint].at;
    const inner = new THREE.Group();
    inner.position.set(-x, -y, -z);
    outer.add(inner);
    return inner;
  }

  /** Lids, how far out the tongue is and which way it curls, where the eyes
   *  look, and the swing of the tag. */
  set(
    shut: number,
    out: number,
    curl: number,
    lookX: number,
    lookY: number,
    swing: number,
  ): void {
    for (const lid of this.lids) {
      lid.rotation.x = -0.95 + shut * 1.8;
    }
    for (const eye of this.eyes) {
      eye.rotation.set(-lookY, lookX, 0);
    }
    this.tongue.scale.set(1, 1, 0.55 + out * 0.95);
    this.tongue.rotation.x = 0.12 + curl;
    this.tag.rotation.z = swing;
  }
}

/** A strap laid round the neck, just proud of the fur wherever that is, and
 *  the place at the front of it where the tag hangs. */
function collar(skin: THREE.BufferGeometry): {
  strap: THREE.BufferGeometry;
  front: THREE.Vector3;
} {
  const middle = new THREE.Vector3(0, 0.69, 0.367);
  const along = new THREE.Vector3(0, 0.78, 0.63).normalize();
  const side = new THREE.Vector3(1, 0, 0);
  const fore = new THREE.Vector3().crossVectors(side, along);
  const STEPS = 48;
  const HALF = 0.021;
  const PROUD = 0.012;
  const far = new Array<number>(STEPS).fill(0);
  const p = new THREE.Vector3();
  const at = skin.attributes.position;
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i).sub(middle);
    if (Math.abs(p.dot(along)) > HALF || p.lengthSq() > 0.05) {
      continue;
    }
    const x = p.dot(side);
    const y = p.dot(fore);
    const turn = Math.atan2(y, x) / (Math.PI * 2) + 1;
    const n = Math.round(turn * STEPS) % STEPS;
    far[n] = Math.max(far[n], Math.hypot(x, y));
  }
  const near = (i: number): number => far[(i + STEPS) % STEPS];
  const line = far.map((_, i) => {
    // Pulled straight across any hollow, as a strap is.
    const r = Math.max(near(i - 1), near(i), near(i + 1)) + PROUD;
    const a = (i / STEPS) * Math.PI * 2;
    return new THREE.Vector3()
      .addScaledVector(side, Math.cos(a) * r)
      .addScaledVector(fore, Math.sin(a) * r);
  });
  const curve = new THREE.CatmullRomCurve3(line, true);
  const ROUND = 96;
  const EDGE = 8;
  const points: Array<number> = [];
  const faces: Array<number> = [];
  for (let i = 0; i <= ROUND; i++) {
    const c = curve.getPoint((i / ROUND) % 1);
    const out = c.clone().normalize();
    for (let j = 0; j <= EDGE; j++) {
      const a = (j / EDGE) * Math.PI * 2;
      p.copy(c)
        .addScaledVector(out, Math.cos(a) * 0.008)
        .addScaledVector(along, Math.sin(a) * HALF)
        .add(middle);
      points.push(p.x, p.y, p.z);
      if (i < ROUND && j < EDGE) {
        const k = i * (EDGE + 1) + j;
        faces.push(k, k + EDGE + 1, k + 1, k + 1, k + EDGE + 1, k + EDGE + 2);
      }
    }
  }
  const strap = new THREE.BufferGeometry();
  strap.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  strap.setIndex(faces);
  strap.computeVertexNormals();
  const front = line
    .reduce((a, b) => (b.z > a.z ? b : a))
    .clone()
    .add(middle);
  front.z += 0.012;
  return {strap, front};
}

/** Brown, soft, nearly all iris, with the window in it. */
function eyeTexture(): THREE.Texture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  if (!g) {
    throw new Error("no 2d context for the dog's eyes");
  }
  const mid = size / 2;
  g.fillStyle = "#1a0e08";
  g.fillRect(0, 0, size, size);
  const iris = g.createRadialGradient(mid, mid, 4, mid, mid, mid * 0.8);
  iris.addColorStop(0, "#9a5a26");
  iris.addColorStop(0.6, "#6e3a16");
  iris.addColorStop(1, "#1f0f07");
  g.fillStyle = iris;
  g.beginPath();
  g.arc(mid, mid, mid * 0.8, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#070302";
  g.beginPath();
  g.arc(mid, mid, mid * 0.4, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(255,255,255,.95)";
  g.beginPath();
  g.ellipse(mid - 15, mid - 20, 9, 11, 0.4, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(255,255,255,.35)";
  g.beginPath();
  g.ellipse(mid + 15, mid + 18, 6, 7, 0.4, 0, Math.PI * 2);
  g.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
