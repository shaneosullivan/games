import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {BIKES} from "../config";

// What a bicycle looks like. It is all tubes, so it is made here and not
// fetched. The pieces that move have names, which kart.ts finds them by: the
// "fork" with the bars on it, the two wheels, the "crank" and its pedals.
//
// It faces north, stood on the ground with the middle of its wheels at nothing.

type Spot = readonly [number, number, number];
/** The shapes of one piece, by what each is made of. */
type Bits = Partial<
  Record<keyof typeof BIKES.stuff, Array<THREE.BufferGeometry>>
>;

const up = new THREE.Vector3(0, 1, 0);

/** A tube from one place to another, and thinner at the end if need be. */
function tube(a: Spot, b: Spot, thick: number, end = thick, sides = 9) {
  const from = new THREE.Vector3(...a);
  const way = new THREE.Vector3(...b).sub(from);
  const long = way.length();
  return new THREE.CylinderGeometry(end, thick, long, sides)
    .translate(0, long / 2, 0)
    .applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(up, way.normalize()),
    )
    .translate(...a);
}

/** A ring stood up as a wheel is. */
const ring = (round: number, thick: number, sides: number, long: number) =>
  new THREE.TorusGeometry(round, thick, sides, long).rotateY(Math.PI / 2);

const box = (size: Spot, at: Spot): THREE.BufferGeometry =>
  new THREE.BoxGeometry(...size).translate(...at);

function wheel(name: string, round: number): THREE.Group {
  const spokes: Array<THREE.BufferGeometry> = [];
  const rim = round - 0.035;
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2;
    const side = k % 2 ? 0.022 : -0.022;
    // They cross each other, and do not come straight out of the middle.
    const b = a + (k % 4 < 2 ? 0.5 : -0.5);
    spokes.push(
      tube(
        [side, 0.02 * Math.cos(b), 0.02 * Math.sin(b)],
        [0, rim * Math.cos(a), rim * Math.sin(a)],
        0.0018,
        0.0018,
        3,
      ),
    );
  }
  return piece(name, [0, 0, 0], {
    black: [ring(round - 0.019, 0.019, 8, 40)],
    metal: [
      ring(rim - 0.004, 0.009, 5, 40),
      tube([-0.045, 0, 0], [0.045, 0, 0], 0.017),
      ...spokes,
    ],
    // So that it can be seen to go round.
    light: [box([0.012, 0.05, 0.022], [0.012, rim * 0.62, 0])],
  });
}

const made = new Map<string, THREE.MeshStandardMaterial>();

/** All of one kind of stuff is one material, but for the paint. */
function stuff(
  kind: keyof typeof BIKES.stuff,
  paint: number,
): THREE.MeshStandardMaterial {
  const key = kind === "paint" ? `paint${paint}` : kind;
  let one = made.get(key);
  if (!one) {
    const {colour, rough} = BIKES.stuff[kind];
    one = new THREE.MeshStandardMaterial({
      color: kind === "paint" ? paint : colour,
      roughness: rough,
      metalness: 0,
    });
    one.name = kind;
    made.set(key, one);
  }
  return one;
}

/** One piece that moves by itself, about `at`. */
function piece(name: string, at: Spot, bits: Bits, paint = 0): THREE.Group {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(...at);
  for (const [kind, shapes] of Object.entries(bits)) {
    const plain = shapes.map(s => (s.index ? s.toNonIndexed() : s));
    const shape = mergeGeometries(plain);
    shape.deleteAttribute("uv");
    group.add(
      new THREE.Mesh(shape, stuff(kind as keyof typeof BIKES.stuff, paint)),
    );
  }
  return group;
}

/** Where the front of its lamp is, which goes before the basket if there is one,
 *  or there would be only the shadow of that to ride by. */
export function bikeLamp(basket: boolean): Spot {
  const {hands} = BIKES.spec;
  const back = BIKES.frame.head.top[1];
  return basket
    ? [0, hands.high - 0.13, back - 0.36]
    : [0, hands.high - 0.1, back - 0.09];
}

/** A bicycle of one colour, and a basket on the front of it or not. */
export function bikeShape(paint: number, basket: boolean): THREE.Group {
  const {spec, frame: F} = BIKES;
  const {axles, wheels, pedals, hands} = spec;
  const round = wheels.back;
  const bb: Spot = [0, pedals.high, pedals.back];
  const seat: Spot = [0, F.seat.high, F.seat.back];
  const part = (t: number): Spot => [
    0,
    bb[1] + (seat[1] - bb[1]) * t,
    bb[2] + (seat[2] - bb[2]) * t,
  ];
  const {low, top} = F.head;
  const low3: Spot = [0, low[0], low[1]];
  const top3: Spot = [0, top[0], top[1]];
  const hub: Spot = [0, round, axles];
  const beside = ([, y, z]: Spot, x: number): Spot => [x, y, z];

  const frame = piece(
    "bike",
    [0, 0, 0],
    {
      paint: [
        tube(low3, top3, 0.021),
        tube([0, low[0] + 0.03, low[1] + 0.01], bb, 0.019),
        tube([0, top[0] - 0.05, top[1] - 0.017], part(0.8), 0.016),
        tube(bb, part(0.86), 0.017),
        ...[-1, 1].flatMap(s => [
          tube(beside(part(0.78), s * 0.018), beside(hub, s * 0.055), 0.009),
          tube(beside(bb, s * 0.03), beside(hub, s * 0.055), 0.01),
        ]),
        tube([-0.035, bb[1], bb[2]], [0.035, bb[1], bb[2]], 0.026),
      ],
      metal: [
        tube(part(0.84), part(1), 0.012),
        // The stand it leans on, folded down.
        tube([-0.04, 0.27, 0.36], [-0.09, 0.02, 0.4], 0.008),
        // The top and the bottom of the chain.
        tube(
          [0.045, bb[1] + 0.075, bb[2]],
          [0.045, round + 0.032, axles],
          0.005,
        ),
        tube(
          [0.045, bb[1] - 0.075, bb[2]],
          [0.045, round - 0.032, axles],
          0.005,
        ),
        tube([0.038, round, axles], [0.052, round, axles], 0.034),
      ],
      black: [
        new THREE.SphereGeometry(1, 16, 10)
          .scale(0.075, 0.03, 0.085)
          .translate(0, seat[1] + 0.004, seat[2] + 0.05),
        new THREE.SphereGeometry(1, 14, 10)
          .scale(0.03, 0.024, 0.12)
          .translate(0, seat[1] + 0.006, seat[2] - 0.05),
      ],
      red: [box([0.035, 0.04, 0.02], [0, seat[1] - 0.08, seat[2] + 0.05])],
    },
    paint,
  );
  const behind = wheel("wheel_back", round);
  behind.position.set(...hub);

  // Everything that turns with the bars: made where it is, and then moved to
  // be about the line that it turns on.
  const {high, back, wide} = hands;
  const lamp = bikeLamp(basket);
  const fork = piece(
    "fork",
    low3,
    {
      paint: [-1, 1].map(s =>
        tube(
          beside([0, low[0] - 0.02, low[1] - 0.006], s * 0.045),
          [s * 0.05, wheels.front, -axles],
          0.013,
          0.009,
        ),
      ),
      metal: [
        tube(
          [-0.045, low[0] - 0.02, low[1]],
          [0.045, low[0] - 0.02, low[1]],
          0.014,
        ),
        tube(top3, [0, high - 0.01, top[1] + 0.02], 0.013),
        tube(
          [0, high - 0.01, top[1] + 0.02],
          [0, high - 0.01, back - 0.05],
          0.013,
        ),
        ...[-1, 1].map(s =>
          tube(
            [0, high - 0.01, back - 0.05],
            [s * (wide - 0.06), high, back],
            0.01,
          ),
        ),
        new THREE.SphereGeometry(0.022, 10, 8).translate(
          0.07,
          high + 0.018,
          back - 0.04,
        ),
      ],
      black: [-1, 1].map(s =>
        tube(
          [s * (wide - 0.07), high, back],
          [s * (wide + 0.05), high, back + 0.02],
          0.016,
        ),
      ),
      light: [tube([lamp[0], lamp[1], lamp[2] + 0.045], lamp, 0.018, 0.027)],
      ...(basket ? {wicker: wicker(high - 0.05, top[1] - 0.2)} : {}),
    },
    paint,
  );
  const rake = Math.atan2(top[1] - low[1], top[0] - low[0]);
  fork.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), rake);
  const back2 = new THREE.Matrix4()
    .compose(fork.position, fork.quaternion, fork.scale)
    .invert();
  for (const o of fork.children) {
    (o as THREE.Mesh).geometry.applyMatrix4(back2);
  }
  const front = wheel("wheel_front", wheels.front);
  front.position.set(0, wheels.front, -axles).applyMatrix4(back2);
  fork.add(front);

  const {crank} = spec.bike;
  const cranks = piece("crank", bb, {
    metal: [
      ring(0.075, 0.006, 5, 24).translate(0.045, 0, 0),
      ...[0, 1, 2].map(k => {
        const a = (k / 3) * Math.PI * 2;
        return tube(
          [0.045, 0, 0],
          [0.045, 0.075 * Math.cos(a), 0.075 * Math.sin(a)],
          0.007,
          0.007,
          4,
        );
      }),
      tube([0.055, 0, 0], [0.065, crank, 0], 0.011, 0.009),
      tube([-0.055, 0, 0], [-0.065, -crank, 0], 0.011, 0.009),
    ],
  });
  for (const [name, s] of [
    ["pedal_R", 1],
    ["pedal_L", -1],
  ] as const) {
    cranks.add(
      piece(name, [s * pedals.apart, s * crank, 0], {
        black: [box([0.085, 0.018, 0.075], [0, 0, 0])],
      }),
    );
  }
  frame.add(behind, fork, cranks);
  return frame;
}

/** The slats and hoops of a basket whose rim is at `y`, in the middle at `z`. */
function wicker(y: number, z: number): Array<THREE.BufferGeometry> {
  const bits: Array<THREE.BufferGeometry> = [];
  const deep = 0.19;
  const at = (a: number, down: number): Spot => {
    const size = 1 - 0.22 * down;
    // Between round and square.
    const c = Math.cos(a);
    const s = Math.sin(a);
    const out = 1 / (Math.abs(c) ** 4 + Math.abs(s) ** 4) ** 0.25;
    return [c * out * 0.15 * size, y - deep * down, z + s * out * 0.11 * size];
  };
  const n = 24;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const b = ((k + 1) / n) * Math.PI * 2;
    bits.push(tube(at(a, 0), at(a, 1), 0.005, 0.005, 4));
    for (const down of [0, 0.25, 0.5, 0.75, 1]) {
      const thick = down === 0 ? 0.009 : 0.005;
      bits.push(tube(at(a, down), at(b, down), thick, thick, 4));
    }
  }
  bits.push(box([0.23, 0.008, 0.17], [0, y - deep, z]));
  return bits;
}
