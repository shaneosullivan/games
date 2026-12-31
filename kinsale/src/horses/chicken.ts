import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {dress} from "../render/lit";
import {COAT} from "./cat";

// A rubber chicken. It is carried by the middle, so it is two halves that hang
// down from there: its neck and head one way, and its body and legs the other.

type Spot = readonly [number, number, number];

const YELLOW = 0xf0bf2c;
const ORANGE = 0xe8802a;
const RED = 0xd3261f;

function painted(g: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const c = new THREE.Color(hex);
  const n = g.getAttribute("position").count;
  const all = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) {
    c.toArray(all, k * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(all, 3));
  g.deleteAttribute("uv");
  return g;
}

const ball = (at: Spot, size: Spot, hex: number): THREE.BufferGeometry =>
  painted(
    new THREE.SphereGeometry(1, 14, 10).scale(...size).translate(...at),
    hex,
  );

const along = new THREE.Vector3(0, 1, 0);
/** A tube from one place to another, thinner at the end. */
function tube(a: Spot, b: Spot, r0: number, r1: number, hex: number) {
  const from = new THREE.Vector3(...a);
  const way = new THREE.Vector3(...b).sub(from);
  const long = way.length();
  return painted(
    new THREE.CylinderGeometry(r1, r0, long, 10)
      .translate(0, long / 2, 0)
      .applyQuaternion(
        new THREE.Quaternion().setFromUnitVectors(along, way.normalize()),
      )
      .translate(...a),
    hex,
  );
}

export class Chicken {
  readonly group = new THREE.Group();
  private readonly halves: ReadonlyArray<THREE.Mesh>;

  constructor() {
    const rubber = dress(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.42,
        defines: {NO_FIGURE: ""},
      }),
      COAT,
    );
    const front = [
      tube([-0.01, 0, 0], [0.12, 0.004, 0], 0.024, 0.019, YELLOW),
      ball([0.138, 0.008, 0], [0.031, 0.028, 0.025], YELLOW),
      // Its beak is open: it never stops shouting.
      tube([0.16, 0.012, 0], [0.198, 0.02, 0], 0.012, 0.002, ORANGE),
      tube([0.16, 0.002, 0], [0.19, -0.01, 0], 0.01, 0.002, ORANGE),
      ball([0.125, 0.038, 0], [0.013, 0.015, 0.006], RED),
      ball([0.14, 0.041, 0], [0.012, 0.017, 0.006], RED),
      ball([0.155, 0.036, 0], [0.01, 0.012, 0.006], RED),
      ball([0.153, -0.024, 0], [0.009, 0.016, 0.006], RED),
      ...[1, -1].flatMap(s => [
        ball([0.146, 0.016, s * 0.021], [0.008, 0.008, 0.006], 0xffffff),
        ball([0.149, 0.016, s * 0.026], [0.004, 0.004, 0.003], 0x101010),
      ]),
    ];
    const back = [
      tube([0.01, 0, 0], [-0.05, 0, 0], 0.024, 0.036, YELLOW),
      ball([-0.095, -0.004, 0], [0.075, 0.046, 0.044], YELLOW),
      ball([-0.17, 0.018, 0], [0.026, 0.02, 0.012], YELLOW),
      ...[1, -1].flatMap(s => [
        ball([-0.085, 0.004, s * 0.043], [0.042, 0.022, 0.009], 0xdca81f),
        tube(
          [-0.13, -0.022, s * 0.02],
          [-0.255, -0.02, s * 0.03],
          0.011,
          0.007,
          ORANGE,
        ),
        ...[-1, 0, 1].map(k =>
          tube(
            [-0.252, -0.02, s * 0.03],
            [-0.288, -0.018, s * 0.03 + k * 0.016],
            0.006,
            0.003,
            ORANGE,
          ),
        ),
      ]),
    ];
    this.halves = [front, back].map(bits => {
      const mesh = new THREE.Mesh(mergeGeometries(bits), rubber);
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    });
    this.group.scale.setScalar(1.25);
  }

  /** How far each half of it hangs down, radians. */
  droop(much: number): void {
    this.halves[0].rotation.z = -much;
    this.halves[1].rotation.z = much;
  }
}
