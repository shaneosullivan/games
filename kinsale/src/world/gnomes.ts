import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {GNOMES} from "../config";
import {onlyOnCard} from "../render/builder";
import {dress} from "../render/lit";
import {stems} from "./stems";
import type {Streets} from "./streets";

// The garden gnomes at Robin Rise. Each has a coat and a hat of his own, and
// something to do: it is a house with rally cars, so one has the flag, one a
// steering wheel and one has won. All of them are one mesh, in the colours of
// its corners, and they are glazed.

type V = readonly [number, number, number];

const SKIN = 0xf0b48c;
const BEARD = 0xf6f3ea;
const DARK = 0x2a211c;
const GOLD = 0xf2bd2c;
const WOOD = 0x8a5a33;

/** What one is made of, about his own feet and facing south, metres. */
class Clay {
  readonly parts: Array<THREE.BufferGeometry> = [];

  put(
    shape: THREE.BufferGeometry,
    colour: number,
    at: V = [0, 0, 0],
    turned: V = [0, 0, 0],
    scale: V = [1, 1, 1],
  ): void {
    const one = shape.index ? shape.toNonIndexed() : shape;
    one.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...at),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...turned)),
        new THREE.Vector3(...scale),
      ),
    );
    one.deleteAttribute("uv");
    const {count} = one.getAttribute("position");
    const {r, g, b} = new THREE.Color(colour);
    const paint = new Float32Array(count * 3);
    for (let k = 0; k < count; k++) {
      paint.set([r, g, b], k * 3);
    }
    one.setAttribute("color", new THREE.BufferAttribute(paint, 3));
    this.parts.push(one);
  }

  ball(r: number, colour: number, at: V, scale?: V, turned?: V): void {
    this.put(new THREE.SphereGeometry(r, 12, 8), colour, at, turned, scale);
  }

  /** Turned on a wheel: how wide it is at each height. */
  pot(sides: ReadonlyArray<readonly [number, number]>, colour: number): void {
    this.put(
      new THREE.LatheGeometry(
        sides.map(([r, y]) => new THREE.Vector2(r, y)),
        16,
      ),
      colour,
    );
  }

  /** A stick from one place to another. */
  stick(from: V, to: V, r: number, colour: number, thin = r): void {
    const a = new THREE.Vector3(...from);
    const way = new THREE.Vector3(...to).sub(a);
    const long = way.length();
    const shape = new THREE.CylinderGeometry(thin, r, long, 8)
      .translate(0, long / 2, 0)
      .applyQuaternion(
        new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          way.normalize(),
        ),
      );
    this.put(shape, colour, from);
  }
}

type Does = (typeof GNOMES.all)[number]["does"];

/** Where his hands are for each: to his right, and to his left. */
const HANDS: Readonly<Record<Does, readonly [V, V]>> = {
  flag: [
    [-0.16, 0.33, 0.06],
    [0.13, 0.17, 0.05],
  ],
  cup: [
    [-0.06, 0.4, 0.12],
    [0.06, 0.4, 0.12],
  ],
  wheel: [
    [-0.07, 0.24, 0.17],
    [0.07, 0.24, 0.17],
  ],
  fish: [
    [-0.05, 0.2, 0.16],
    [0.05, 0.18, 0.13],
  ],
  lamp: [
    [-0.13, 0.17, 0.05],
    [0.13, 0.26, 0.12],
  ],
  digs: [
    [-0.14, 0.25, 0.1],
    [0.13, 0.17, 0.05],
  ],
  waves: [
    [-0.18, 0.4, 0.04],
    [0.13, 0.17, 0.05],
  ],
  stands: [
    [-0.12, 0.17, 0.07],
    [0.12, 0.17, 0.07],
  ],
};

function toadstool(c: Clay, x: number, z: number, size: number): void {
  c.stick([x, 0, z], [x, 0.12 * size, z], 0.04 * size, 0xf3ead6, 0.03 * size);
  c.ball(0.11 * size, 0xd42a22, [x, 0.11 * size, z], [1, 0.62, 1]);
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4;
    const out = k === 0 ? 0 : 0.35 + 0.4 * ((k * 0.37) % 1);
    c.ball(
      0.018 * size,
      0xffffff,
      [
        x + Math.sin(a) * out * 0.1 * size,
        (0.11 + 0.068 * Math.sqrt(1 - out * out)) * size,
        z + Math.cos(a) * out * 0.1 * size,
      ],
      [1, 0.5, 1],
    );
  }
}

/** What he has with him. */
function holding(c: Clay, does: Does): void {
  const [[x, y, z]] = HANDS[does];
  if (does === "flag") {
    c.stick([x, y - 0.12, z], [x - 0.03, y + 0.34, z], 0.008, WOOD);
    // Black and white squares, flying out to the side.
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 4; j++) {
        c.put(
          new THREE.BoxGeometry(0.041, 0.041, 0.006),
          (i + j) % 2 ? 0x111111 : 0xffffff,
          [
            x - 0.05 - i * 0.04,
            y + 0.32 - j * 0.04,
            z + 0.012 * Math.sin(i * 1.3),
          ],
          [0, -0.38 * Math.cos(i * 1.3), 0],
        );
      }
    }
  } else if (does === "cup") {
    c.put(
      new THREE.LatheGeometry(
        [
          [0, 0],
          [0.035, 0],
          [0.03, 0.02],
          [0.01, 0.035],
          [0.012, 0.055],
          [0.05, 0.085],
          [0.056, 0.14],
          [0.046, 0.14],
          [0, 0.075],
        ].map(([r, h]) => new THREE.Vector2(r, h)),
        14,
      ),
      GOLD,
      [0, 0.41, 0.135],
    );
    for (const s of [-1, 1]) {
      c.put(new THREE.TorusGeometry(0.024, 0.006, 6, 12), GOLD, [
        s * 0.062,
        0.52,
        0.135,
      ]);
    }
  } else if (does === "wheel") {
    const lean: V = [-0.5, 0, 0];
    c.put(
      new THREE.TorusGeometry(0.075, 0.011, 8, 22),
      DARK,
      [0, 0.24, 0.19],
      lean,
    );
    for (const a of [0, 2.09, 4.19]) {
      c.put(
        new THREE.BoxGeometry(0.014, 0.07, 0.006).translate(0, 0.036, 0),
        0xc7ccd1,
        [0, 0.24, 0.19],
        [-0.5, 0, a],
      );
    }
    c.ball(0.016, 0xd42a22, [0, 0.24, 0.195]);
  } else if (does === "fish") {
    c.stick([0.03, 0.15, 0.1], [-0.1, 0.52, 0.5], 0.009, WOOD, 0.004);
    c.stick([-0.1, 0.52, 0.5], [-0.1, 0.17, 0.5], 0.0025, 0xf4f4f4);
    c.ball(0.03, 0x4fa7d8, [-0.1, 0.13, 0.5], [0.45, 1.5, 0.9]);
    c.put(
      new THREE.ConeGeometry(0.026, 0.035, 8),
      0x4fa7d8,
      [-0.1, 0.08, 0.5],
      [0, 0, 0],
      [0.4, 1, 1],
    );
  } else if (does === "lamp") {
    const [lx, ly, lz] = HANDS.lamp[1];
    c.stick([lx, ly, lz], [lx, ly - 0.05, lz], 0.004, DARK);
    c.put(new THREE.ConeGeometry(0.036, 0.03, 8), DARK, [lx, ly - 0.05, lz]);
    c.put(new THREE.CylinderGeometry(0.024, 0.024, 0.06, 10), 0xffdf70, [
      lx,
      ly - 0.09,
      lz,
    ]);
    c.put(new THREE.CylinderGeometry(0.034, 0.034, 0.012, 8), DARK, [
      lx,
      ly - 0.125,
      lz,
    ]);
  } else if (does === "digs") {
    c.stick([x, 0.09, z + 0.01], [x, 0.42, z], 0.009, WOOD);
    c.stick([x - 0.03, 0.42, z], [x + 0.03, 0.42, z], 0.008, WOOD);
    c.put(new THREE.BoxGeometry(0.075, 0.1, 0.01), 0xaeb4ba, [
      x,
      0.05,
      z + 0.012,
    ]);
  }
}

function gnome({
  does,
  coat,
  hat,
}: {
  does: Does;
  coat: number;
  hat: number;
}): THREE.BufferGeometry {
  const c = new Clay();
  for (const s of [-1, 1]) {
    c.ball(0.046, DARK, [s * 0.05, 0.032, 0.03], [1, 0.75, 1.5]);
  }
  c.pot(
    [
      [0, 0.04],
      [0.08, 0.04],
      [0.1, 0.09],
      [0.1, 0.14],
    ],
    0x31456e,
  );
  c.pot(
    [
      [0.1, 0.1],
      [0.128, 0.11],
      [0.126, 0.19],
      [0.092, 0.265],
      [0.05, 0.3],
    ],
    coat,
  );
  c.pot(
    [
      [0.128, 0.148],
      [0.133, 0.15],
      [0.133, 0.176],
      [0.127, 0.178],
    ],
    DARK,
  );
  c.put(new THREE.BoxGeometry(0.042, 0.036, 0.012), GOLD, [0, 0.163, 0.133]);
  HANDS[does].forEach((hand, n) => {
    const s = n ? 1 : -1;
    c.ball(0.036, coat, [s * 0.088, 0.25, 0]);
    c.stick([s * 0.088, 0.25, 0], hand, 0.034, coat, 0.027);
    c.ball(0.03, SKIN, hand);
  });
  // His face, most of it beard.
  c.ball(0.077, SKIN, [0, 0.345, 0]);
  c.ball(0.024, 0xe89070, [0, 0.348, 0.085]);
  for (const s of [-1, 1]) {
    c.ball(0.011, 0x15110f, [s * 0.03, 0.37, 0.068]);
    c.ball(0.018, 0xea8d74, [s * 0.047, 0.343, 0.057], [1, 0.8, 0.5]);
    c.ball(0.02, SKIN, [s * 0.078, 0.35, 0], [0.6, 1.1, 0.8]);
    c.ball(
      0.026,
      BEARD,
      [s * 0.026, 0.322, 0.083],
      [1.25, 0.5, 0.6],
      [0, 0, s * -0.35],
    );
  }
  c.put(
    new THREE.ConeGeometry(0.076, 0.18, 14),
    BEARD,
    [0, 0.248, 0.062],
    [Math.PI + 0.12, 0, 0],
    [1, 1, 0.6],
  );
  c.ball(0.074, BEARD, [0, 0.322, 0.022], [1.04, 0.5, 0.86]);
  // A tall hat, with the end of it fallen over a little.
  const tall = new THREE.LatheGeometry(
    [
      [0.074, 0.384],
      [0.094, 0.384],
      [0.092, 0.402],
      [0.074, 0.45],
      [0.05, 0.51],
      [0.026, 0.57],
      [0.01, 0.61],
      [0, 0.62],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    16,
  );
  const at = tall.getAttribute("position");
  for (let k = 0; k < at.count; k++) {
    at.setX(k, at.getX(k) + 0.05 * ((at.getY(k) - 0.384) / 0.236) ** 2);
  }
  tall.computeVertexNormals();
  c.put(tall, hat);
  holding(c, does);
  if (does === "stands") {
    // Up on one, with another beside it.
    c.parts.forEach(one => one.translate(0, 0.25, 0));
    toadstool(c, 0, 0, 1.45);
    toadstool(c, 0.24, 0.1, 0.8);
  }
  return mergeGeometries(c.parts);
}

export function buildGnomes(streets: Streets): THREE.Mesh {
  const {size, thick} = GNOMES;
  const turned = new THREE.Matrix4();
  const all = GNOMES.all.map(one => {
    const [x, z] = one.at;
    const y = streets.top(x, z) + one.up;
    const [tx, tz] = one.sees;
    stems.add(x, z, thick);
    return gnome(one)
      .scale(size, size, size)
      .applyMatrix4(
        turned.makeRotationY(Math.atan2(tx - x, tz - z)).setPosition(x, y, z),
      );
  });
  const mesh = new THREE.Mesh(
    mergeGeometries(all),
    dress(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.42,
        side: THREE.DoubleSide,
      }),
    ),
  );
  mesh.castShadow = mesh.receiveShadow = true;
  onlyOnCard(mesh);
  return mesh;
}
