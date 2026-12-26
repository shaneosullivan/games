import {strapRound} from "./strap";
import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {JOINTS} from "./bones";
import type {Breed} from "./breeds";
import {EYE} from "./sculpt";

/** The middle of the collar, on a cat standing still. */
const COLLAR = new THREE.Vector3(0, 0.682, 0.4);

/** Two eyes with no cat round them. */
export interface PairOfEyes {
  group: THREE.Group;
  /** `shut` 0..1, and where they are looking. */
  set(shut: number, lookX: number): void;
}

/** The bits that are not fur: eyes and their lids, nose, mouth, whiskers, and
 *  the collar with its bell. */
export class Face {
  /** Hung on the head bone. */
  readonly head = new THREE.Group();
  /** Hung on the neck bone. */
  readonly collar = new THREE.Group();

  private readonly lids: Array<THREE.Mesh> = [];
  private readonly eyes: Array<THREE.Mesh> = [];
  private readonly mouth: THREE.Mesh;
  private readonly strap: THREE.Mesh;
  private readonly bell = new THREE.Group();
  /** What changes colour from one cat to the next. */
  private readonly iris = document.createElement("canvas");
  private readonly irisMap = new THREE.CanvasTexture(this.iris);
  private readonly lidMat = new THREE.MeshStandardMaterial({
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  private readonly glass = new THREE.MeshPhysicalMaterial({
    map: this.irisMap,
    roughness: 0.12,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.2,
  });
  private readonly ball = new THREE.SphereGeometry(EYE.r, 32, 24);
  private readonly lidShape = new THREE.SphereGeometry(
    EYE.r * 1.045,
    28,
    12,
    0,
    Math.PI * 2,
    0,
    Math.PI / 2,
  );
  private readonly noseMat = new THREE.MeshPhysicalMaterial({
    roughness: 0.38,
    clearcoat: 0.5,
    clearcoatRoughness: 0.35,
  });
  private readonly lipMat = new THREE.MeshStandardMaterial({roughness: 0.8});
  private readonly leather = new THREE.MeshPhysicalMaterial({
    roughness: 0.45,
    clearcoat: 0.3,
    side: THREE.DoubleSide,
  });

  constructor() {
    this.strap = new THREE.Mesh(new THREE.BufferGeometry(), this.leather);
    // Everything is placed where it is on the standing cat, and the group
    // takes the bone's own place back off.
    const [hx, hy, hz] = JOINTS.head.at;
    const inner = new THREE.Group();
    inner.position.set(-hx, -hy, -hz);
    this.head.add(inner);

    // The picture is thrown straight onto the front of the eye.
    const at = this.ball.attributes.position;
    const uv = this.ball.attributes.uv;
    for (let i = 0; i < at.count; i++) {
      uv.setXY(
        i,
        0.5 + (at.getX(i) / EYE.r) * 0.5,
        0.5 + (at.getY(i) / EYE.r) * 0.5,
      );
    }
    for (const s of [-1, 1]) {
      const socket = new THREE.Group();
      socket.position.set(s * EYE.x, EYE.y, EYE.z);
      // Turned out a little, as they are, and tipped up at the corners.
      socket.rotation.set(-0.04, s * 0.3, s * 0.16);
      const eye = new THREE.Mesh(this.ball, this.glass);
      const lid = new THREE.Mesh(this.lidShape, this.lidMat);
      const under = new THREE.Mesh(this.lidShape, this.lidMat);
      under.rotation.x = Math.PI + 1.02;
      socket.add(eye, lid, under);
      inner.add(socket);
      this.eyes.push(eye);
      this.lids.push(lid);
    }

    const nose = new THREE.SphereGeometry(1, 20, 14);
    const np = nose.attributes.position;
    for (let i = 0; i < np.count; i++) {
      // Wide at the top and narrow below: a little triangle, softened.
      const y = np.getY(i);
      np.setX(i, np.getX(i) * (0.62 + 0.38 * y));
    }
    nose.scale(0.026, 0.0175, 0.015);
    nose.computeVertexNormals();
    const noseMesh = new THREE.Mesh(nose, this.noseMat);
    noseMesh.position.set(0, 0.803, 0.686);
    inner.add(noseMesh);

    // The line under the nose, and the smile.
    const line = (points: Array<[number, number, number]>, r: number) =>
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))),
        12,
        r,
        6,
      );
    const smile = mergeGeometries([
      line(
        [
          [0, 0.79, 0.69],
          [0, 0.762, 0.688],
        ],
        0.0028,
      ),
      ...[-1, 1].map(s =>
        line(
          [
            [0, 0.763, 0.688],
            [s * 0.018, 0.747, 0.688],
            [s * 0.042, 0.748, 0.674],
            [s * 0.062, 0.766, 0.652],
          ],
          0.0028,
        ),
      ),
    ]);
    inner.add(new THREE.Mesh(smile, this.lipMat));
    this.mouth = new THREE.Mesh(
      new THREE.SphereGeometry(1, 18, 12),
      new THREE.MeshStandardMaterial({color: 0x8c2f33, roughness: 0.5}),
    );
    this.mouth.position.set(0, 0.744, 0.668);
    inner.add(this.mouth);

    const whiskers: Array<THREE.BufferGeometry> = [];
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const up = (i % 3) * 0.013;
        const back = Math.floor(i / 3) * 0.014;
        const lift = ((i % 3) - 0.8) * 0.07;
        whiskers.push(
          line(
            [
              [s * (0.05 + back), 0.757 + up, 0.676 - back],
              [s * 0.15, 0.768 + up + lift * 0.6, 0.692 - back],
              [s * 0.265, 0.745 + up + lift * 1.3, 0.64 - back],
            ],
            0.0016,
          ),
        );
      }
    }
    inner.add(
      new THREE.Mesh(
        mergeGeometries(whiskers),
        new THREE.MeshStandardMaterial({color: 0xffffff, roughness: 0.4}),
      ),
    );

    this.irisMap.colorSpace = THREE.SRGBColorSpace;
    this.makeCollar();
    this.set(0, 0, 0, 0);
  }

  dress(breed: Breed): void {
    this.lidMat.color.set(breed.lid);
    this.noseMat.color.set(breed.nose);
    this.lipMat.color.set(breed.mouth);
    this.leather.color.set(breed.collar);
    drawIris(this.iris, breed.eyes);
    this.irisMap.needsUpdate = true;
  }

  private makeCollar(): void {
    this.strap.castShadow = true;
    const gold = new THREE.MeshStandardMaterial({
      color: 0xffc23d,
      metalness: 1,
      roughness: 0.22,
    });
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.03, 24, 18), gold);
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.03, 0.004, 8, 24),
      gold,
    );
    band.rotation.x = Math.PI / 2;
    this.bell.add(bell, band);
    const [x, y, z] = JOINTS.neck.at;
    // Turns about its own middle, and not about the joint below it.
    this.collar.position.copy(COLLAR).sub(new THREE.Vector3(x, y, z));
    const inner = new THREE.Group();
    inner.position.copy(COLLAR).negate();
    inner.add(this.strap, this.bell);
    this.collar.add(inner);
  }

  /** Keeps the collar flat while the neck leans by `lean`, as a loose one
   *  hangs. Only so far: past that it would cut through the neck. */
  level(lean: number): void {
    this.collar.rotation.x = Math.max(-0.4, Math.min(0.4, -lean));
  }

  /** Cuts the collar to go round this neck: level, and on top of the fur. */
  fit(skin: THREE.BufferGeometry): void {
    const {strap, front} = strapRound(skin, {
      middle: COLLAR,
      along: new THREE.Vector3(0, 1, 0),
      half: 0.0165,
      proud: 0.002,
      over: 0.42,
    });
    this.strap.geometry.dispose();
    this.strap.geometry = strap;
    this.bell.position.set(0, front.y - 0.036, front.z + 0.006);
  }

  /** Another pair the same, which change colour whenever the cat does.
   *  `apart` is from the middle to each. */
  another(size: number, apart: number): PairOfEyes {
    const group = new THREE.Group();
    const balls: Array<THREE.Mesh> = [];
    const lids: Array<THREE.Mesh> = [];
    for (const s of [-1, 1]) {
      const socket = new THREE.Group();
      socket.position.x = s * apart;
      socket.rotation.z = s * 0.16;
      socket.scale.setScalar(size / EYE.r);
      const eye = new THREE.Mesh(this.ball, this.glass);
      const lid = new THREE.Mesh(this.lidShape, this.lidMat);
      socket.add(eye, lid);
      group.add(socket);
      balls.push(eye);
      lids.push(lid);
    }
    return {
      group,
      set: (shut, lookX) => {
        lids.forEach(lid => {
          lid.rotation.x = -0.86 + shut * 1.9;
        });
        balls.forEach(eye => {
          eye.rotation.y = lookX;
        });
      },
    };
  }

  /**
   * `shut` 0..1 for the lids, `open` 0..1 for the mouth, and where the eyes
   * are looking. The bell swings by `swing`.
   */
  set(shut: number, open: number, lookX: number, swing: number): void {
    for (const lid of this.lids) {
      lid.rotation.x = -0.86 + shut * 1.7;
    }
    for (const eye of this.eyes) {
      eye.rotation.y = lookX;
    }
    this.mouth.scale.set(0.026, 0.001 + open * 0.024, 0.02);
    this.bell.rotation.z = swing;
  }
}

/** A big bright iris with a soft-edged pupil and the light already in it:
 *  the window behind the camera, wherever the cat is. */
function drawIris(canvas: HTMLCanvasElement, eyes: Breed["eyes"]): void {
  const size = 256;
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  if (!g) {
    throw new Error("no 2d context for the eyes");
  }
  const mid = size / 2;
  g.fillStyle = "#2a1a10";
  g.fillRect(0, 0, size, size);
  const iris = g.createRadialGradient(mid, mid, 10, mid, mid, mid * 0.86);
  iris.addColorStop(0, eyes[0]);
  iris.addColorStop(0.45, eyes[1]);
  iris.addColorStop(0.8, eyes[2]);
  iris.addColorStop(1, eyes[3]);
  g.fillStyle = iris;
  g.beginPath();
  g.arc(mid, mid, mid * 0.86, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 150; i++) {
    const a = (i / 150) * Math.PI * 2;
    const r = mid * (0.5 + ((i * 37) % 30) / 100);
    g.strokeStyle = i % 2 ? "rgba(255,250,220,.2)" : "rgba(20,25,20,.2)";
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(mid + Math.cos(a) * 40, mid + Math.sin(a) * 40);
    g.lineTo(mid + Math.cos(a) * r, mid + Math.sin(a) * r);
    g.stroke();
  }
  g.shadowColor = "#0b0705";
  g.shadowBlur = 10;
  g.fillStyle = "#0b0705";
  g.beginPath();
  g.ellipse(mid, mid, mid * 0.33, mid * 0.56, 0, 0, Math.PI * 2);
  g.fill();
  g.shadowBlur = 0;
  g.fillStyle = "rgba(255,255,255,.92)";
  g.beginPath();
  g.ellipse(mid - 26, mid - 38, 17, 21, 0.4, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(255,255,255,.4)";
  g.beginPath();
  g.ellipse(mid + 28, mid + 36, 9, 11, 0.4, 0, Math.PI * 2);
  g.fill();
}
