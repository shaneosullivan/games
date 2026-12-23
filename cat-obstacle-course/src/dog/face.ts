import {strapRound} from "../cat/strap";
import * as THREE from "three";
import {DOG_DROP, DOG_EYE, DOG_JOINTS, snub} from "./body";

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
      socket.position.set(s * ex, ey + DOG_DROP, ez);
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
    nose.position.set(0, 0.823, snub(0.757));
    inner.add(nose);
    const black = new THREE.MeshStandardMaterial({color: 0x050303});
    for (const s of [-1, 1]) {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), black);
      nostril.scale.set(0.0095, 0.007, 0.006);
      nostril.position.set(s * 0.016, 0.8215, snub(0.757) + 0.0215);
      nostril.rotation.z = s * -0.5;
      inner.add(nostril);
    }
    // The crease from the nose down to the lip.
    const crease = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.0028, 0.03, 4, 8),
      new THREE.MeshStandardMaterial({color: 0x4a2e1e}),
    );
    crease.position.set(0, 0.785, snub(0.757) - 0.006);
    crease.rotation.x = 0.12;
    inner.add(crease);

    const wet = this.within(this.jaw, "jaw");
    const mouth = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 12),
      new THREE.MeshStandardMaterial({color: 0x4a1518, roughness: 0.5}),
    );
    mouth.scale.set(0.034, 0.012, 0.045);
    mouth.position.set(0, 0.76, snub(0.66));
    wet.add(mouth);
    const lick = new THREE.SphereGeometry(1, 20, 14);
    lick.scale(0.025, 0.006, 0.05);
    // From its root, so that it can be put out.
    lick.translate(0, 0, 0.04);
    this.tongue = new THREE.Mesh(
      lick,
      new THREE.MeshPhysicalMaterial({
        color: 0xe0707a,
        roughness: 0.35,
        clearcoat: 0.6,
      }),
    );
    this.tongue.position.set(0, 0.756, snub(0.63));
    wet.add(this.tongue);

    const ring = this.within(this.collar, "neck", 0);
    const fit = strapRound(skin, {
      middle: new THREE.Vector3(0, 0.69 - DOG_DROP, 0.367),
      along: new THREE.Vector3(0, 0.78, 0.63).normalize(),
      half: 0.021,
      proud: 0.012,
    });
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

  /** A group in which things are placed where they are on the standing dog:
   *  the grown one, unless told there is no `drop`. */
  private within(
    outer: THREE.Group,
    joint: string,
    drop = DOG_DROP,
  ): THREE.Group {
    const [x, y, z] = DOG_JOINTS[joint].at;
    const inner = new THREE.Group();
    inner.position.set(-x, -y - drop, -z);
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
