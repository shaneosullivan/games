import * as THREE from "three";
import type {Breed} from "./breeds";
import type {Frame} from "./sculpt";

function eyeTexture(hex: number): THREE.Texture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d")!;
  const m = size / 2;
  const c = new THREE.Color(hex);
  const css = (k: number): string =>
    `#${c.clone().multiplyScalar(k).getHexString()}`;
  g.fillStyle = "#b9a48e";
  g.fillRect(0, 0, size, size);
  const white = g.createRadialGradient(m, m, 70, m, m, 128);
  white.addColorStop(0, "rgba(60,30,20,.75)");
  white.addColorStop(1, "rgba(90,50,40,.2)");
  g.fillStyle = white;
  g.fillRect(0, 0, size, size);
  // Nearly all iris: it is what makes a dog's eyes a dog's.
  const iris = g.createRadialGradient(m, m + 14, 14, m, m, 114);
  iris.addColorStop(0, css(2.2));
  iris.addColorStop(0.7, css(1.2));
  iris.addColorStop(1, css(0.35));
  g.fillStyle = iris;
  g.beginPath();
  g.arc(m, m, 114, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#070404";
  g.beginPath();
  g.arc(m, m, 62, 0, Math.PI * 2);
  g.fill();
  const shine = (x: number, y: number, r: number, a: number): void => {
    g.fillStyle = `rgba(255,255,255,${a})`;
    g.beginPath();
    g.arc(m + x, m + y, r, 0, Math.PI * 2);
    g.fill();
  };
  // One small light in it, and no more: a real eye, seen from a way off.
  shine(-26, -34, 27, 1);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Everything on the dog that is not fur: eyes, nose, mouth and tongue. Made
 *  where it would be on the standing dog, and hung from the bone it goes with. */
export class Face {
  readonly head = new THREE.Group();
  readonly jaw = new THREE.Group();
  private readonly lids: Array<THREE.Mesh> = [];
  private readonly eyes: Array<THREE.Mesh> = [];
  private readonly tongue: THREE.Group;

  /** What its eyelids are a darker shade of. */
  readonly lidsFrom: number | readonly [number, number, number];

  constructor(frame: Frame, breed: Breed) {
    const {eye, nose, noseSize: ns, mouth, h, joints} = frame;
    const inner = new THREE.Group();
    inner.position.fromArray(joints.head.at).negate();
    this.head.add(inner);
    const under = new THREE.Group();
    under.position.fromArray(joints.jaw.at).negate();
    this.jaw.add(under);

    const glass = new THREE.MeshPhysicalMaterial({
      map: eyeTexture(breed.eyes),
      roughness: 0.08,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      envMapIntensity: 0.5,
    });
    const c = breed.coat.colour({
      ...blankPlace,
      hx: 0.06,
      hy: 0.03,
      hz: 0.1,
    });
    this.lidsFrom = c;
    const lid = new THREE.Color();
    if (typeof c === "number") {
      lid.set(c);
    } else {
      lid.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
    }
    const lidMat = new THREE.MeshStandardMaterial({
      color: lid.multiplyScalar(0.3),
      roughness: 0.9,
      side: THREE.DoubleSide,
    });
    const r = eye.r;
    const ball = new THREE.SphereGeometry(r, 28, 20);
    const at = ball.attributes.position;
    for (let i = 0; i < at.count; i++) {
      ball.attributes.uv.setXY(
        i,
        0.5 + (at.getX(i) / r) * 0.5,
        0.5 + (at.getY(i) / r) * 0.5,
      );
    }
    const half = new THREE.SphereGeometry(
      r * 1.07,
      24,
      10,
      0,
      Math.PI * 2,
      0,
      Math.PI / 2,
    );
    for (const s of [-1, 1]) {
      const socket = new THREE.Group();
      socket.position.set(s * eye.x, eye.y, eye.z);
      // Tipped down at the outside, which is half of why dogs look kind.
      socket.rotation.set(-0.04, s * 0.3, s * -0.12);
      const e = new THREE.Mesh(ball, glass);
      const upper = new THREE.Mesh(half, lidMat);
      const lower = new THREE.Mesh(half, lidMat);
      lower.rotation.x = Math.PI + 0.98;
      socket.add(e, upper, lower);
      inner.add(socket);
      this.eyes.push(e);
      this.lids.push(upper);
    }

    const leather = new THREE.MeshPhysicalMaterial({
      color: 0x17110f,
      roughness: 0.4,
      clearcoat: 0.8,
      clearcoatRoughness: 0.25,
    });
    const pad = new THREE.SphereGeometry(1, 28, 20);
    const pp = pad.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      // Wider on top, and cut in at the bottom.
      pp.setX(i, pp.getX(i) * (0.78 + 0.22 * pp.getY(i)));
    }
    pad.scale(0.034 * ns, 0.0255 * ns, 0.023 * ns);
    pad.computeVertexNormals();
    const n = new THREE.Mesh(pad, leather);
    n.position.fromArray(nose);
    inner.add(n);
    const black = new THREE.MeshBasicMaterial({color: 0x020101});
    for (const s of [-1, 1]) {
      const hole = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), black);
      hole.scale.set(0.009 * ns, 0.0065 * ns, 0.006 * ns);
      hole.position.set(
        s * 0.0125 * ns,
        nose[1] - 0.001,
        nose[2] + 0.0178 * ns,
      );
      hole.rotation.z = s * -0.5;
      inner.add(hole);
    }

    // The dark of the mouth, and a tongue lying in it.
    const dark = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 12),
      new THREE.MeshStandardMaterial({color: 0x3d1114, roughness: 0.5}),
    );
    dark.scale.set(0.034 * h, 0.012 * h, 0.036 * h);
    dark.position.set(0, mouth[1], mouth[2] - 0.026 * h);
    under.add(dark);
    const lick = new THREE.SphereGeometry(1, 20, 14);
    const lp = lick.attributes.position;
    for (let i = 0; i < lp.count; i++) {
      // A groove down the middle; and over the edge it hangs.
      const x = lp.getX(i);
      const z = lp.getZ(i);
      lp.setXYZ(
        i,
        x * 0.025 * h,
        lp.getY(i) * 0.006 * h -
          0.003 * h * Math.exp(-x * x * 9) -
          Math.max(0, z) ** 2 * 0.034 * h,
        z * 0.044 * h,
      );
    }
    lick.computeVertexNormals();
    lick.translate(0, 0, 0.03 * h);
    this.tongue = new THREE.Group();
    this.tongue.add(
      new THREE.Mesh(
        lick,
        new THREE.MeshPhysicalMaterial({
          color: breed.tongue,
          roughness: 0.35,
          clearcoat: 0.6,
        }),
      ),
    );
    this.tongue.position.set(0, mouth[1] + 0.004 * h, mouth[2] - 0.03 * h);
    under.add(this.tongue);
    this.set(0, 0, 0, 0);
  }

  /** How far shut the eyes are and where they look, and how far out the tongue
   *  is, from 0 to 1. */
  set(shut: number, lookX: number, lookY: number, out: number): void {
    for (const lid of this.lids) {
      lid.rotation.x = -0.98 + shut * 1.86;
    }
    for (const eye of this.eyes) {
      eye.rotation.set(-lookY, lookX, 0);
    }
    this.tongue.scale.set(1, 1, 0.45 + 0.65 * out);
    this.tongue.visible = out > 0.02;
  }
}

/** A bit of forehead. */
const blankPlace = {
  x: 0.06,
  y: 1,
  z: 0.6,
  nx: 0,
  ny: 0.5,
  nz: 0.8,
  on: {
    trunk: 0,
    chest: 0,
    neck: 0,
    skull: 1,
    cheek: 0,
    muzzle: 0,
    ear: 0,
    thigh: 0,
    leg: 0,
    paw: 0,
    tail: 0,
  },
  up: 1.2,
  along: 1,
  tail: 0,
  slow: 0,
  quick: 0,
};
