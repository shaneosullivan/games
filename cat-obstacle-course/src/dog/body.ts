import * as THREE from "three";
import {type Joints, LEGS} from "../cat/bones";
import {
  capsule,
  drawSkin,
  egg,
  type Eye,
  type P,
  type Shape,
} from "../cat/sculpt";

/**
 * A yellow Labrador puppy, sculpted the way the cat is (see cat/sculpt.ts): soft
 * shapes melted together, and one skin drawn round them.
 *
 * Built to the cat's scale — feet at y = 0, nose toward +z, about one unit
 * long — and drawn bigger, so that both can use the same skeleton of names
 * and the same legs.
 */
export const DOG_TAIL = 7;
const TAIL_STEP = 0.058;

/**
 * It was measured as a grown dog, and is made young from that. The body comes
 * down by this much and the legs are pressed up into it; the muzzle is pushed
 * in; and rig.ts makes the whole head bigger. Those three, with the eyes, are
 * nearly all there is to being a puppy.
 */
export const DOG_DROP = 0.105;
const FOOT = 0.045;
const SHOULDER = 0.48;
const SHORT = (SHOULDER - DOG_DROP - FOOT) / (SHOULDER - FOOT);
/** From a height on the grown dog to the same place on the puppy; and back. */
const young = (y: number): number =>
  y >= SHOULDER ? y - DOG_DROP : y > FOOT ? FOOT + (y - FOOT) * SHORT : y;
const grown = (y: number): number =>
  y >= SHOULDER - DOG_DROP
    ? y + DOG_DROP
    : y > FOOT
      ? FOOT + (y - FOOT) / SHORT
      : y;
/** The same for how far forward something on the face is. */
const STOP = 0.57;
export const snub = (z: number): number =>
  z > STOP ? STOP + (z - STOP) * 0.6 : z;

export const DOG_JOINTS: Joints = {
  hips: {at: [0, 0.56, -0.32], parent: null},
  spine: {at: [0, 0.58, -0.06], parent: "hips"},
  chest: {at: [0, 0.57, 0.17], parent: "spine"},
  neck: {at: [0, 0.62, 0.33], parent: "chest"},
  head: {at: [0, 0.81, 0.48], parent: "neck"},
  jaw: {at: [0, 0.778, 0.56], parent: "head"},
  earL: {at: [0.1, 0.9, 0.47], parent: "head"},
  earR: {at: [-0.1, 0.9, 0.47], parent: "head"},
};
for (let i = 0; i < DOG_TAIL; i++) {
  DOG_JOINTS[`tail${i}`] = {
    at: [0, 0.6 - i * 0.006, -0.47 - i * TAIL_STEP],
    parent: i === 0 ? "hips" : `tail${i - 1}`,
  };
}
for (const leg of LEGS) {
  const s = leg[1] === "L" ? 1 : -1;
  const fore = leg[0] === "F";
  const chain: Array<P> = fore
    ? [
        [0.1 * s, 0.48, 0.24],
        [0.115 * s, 0.35, 0.165],
        [0.112 * s, 0.135, 0.2],
        [0.112 * s, 0.045, 0.23],
      ]
    : [
        [0.09 * s, 0.5, -0.33],
        [0.125 * s, 0.34, -0.215],
        [0.112 * s, 0.175, -0.435],
        [0.112 * s, 0.045, -0.385],
      ];
  chain.forEach((at, i) => {
    DOG_JOINTS[`${leg}${i}`] = {
      at,
      parent: i > 0 ? `${leg}${i - 1}` : fore ? "chest" : "hips",
    };
  });
}

for (const name of Object.keys(DOG_JOINTS)) {
  const [x, y, z] = DOG_JOINTS[name].at;
  DOG_JOINTS[name] = {...DOG_JOINTS[name], at: [x, young(y), z]};
}

const NAMES = Object.keys(DOG_JOINTS);

export const DOG_EYE: Eye = {
  x: 0.066,
  y: 0.858 - DOG_DROP,
  z: 0.592,
  r: 0.037,
};

/** An ear: a soft flap folded over at the top and hanging by the cheek. */
function flap(side: number): Shape["distance"] {
  const leaf = egg([0, 0, 0], [0.021, 0.106, 0.06]);
  const c = Math.cos(side * 0.2);
  const s = Math.sin(side * 0.2);
  return (x, y, z) => {
    const dx = x - side * 0.134;
    const dy = y - (0.832 - DOG_DROP);
    const dz = z - 0.482 - dy * 0.12;
    const rx = dx * c + dy * s;
    const ry = dy * c - dx * s;
    // Broad at the fold and coming to a rounded point.
    return leaf(rx, ry, dz / (1 + ry * 4.2));
  };
}

function shapes(): Array<Shape> {
  const list: Array<Shape> = [];
  /** An egg or a sausage put where it would be on the grown dog. */
  const at = ([x, y, z]: P): P => [x, young(y), snub(z)];
  const add = (bone: string, blend: number, distance: Shape["distance"]) => {
    list.push({bone: NAMES.indexOf(bone), blend, distance});
  };

  // Round as a barrel, with a tummy that has had its breakfast.
  add("hips", 0.07, egg(at([0, 0.525, -0.33]), [0.138, 0.142, 0.15]));
  add("spine", 0.08, egg(at([0, 0.505, -0.1]), [0.162, 0.168, 0.235]));
  add("chest", 0.08, egg(at([0, 0.49, 0.13]), [0.156, 0.178, 0.2]));
  add("chest", 0.06, egg(at([0, 0.48, 0.25]), [0.105, 0.135, 0.095]));
  const nape = at([0, 0.78, 0.44]);
  add("neck", 0.07, capsule(at([0, 0.57, 0.27]), nape, 0.128, 0.1));

  // A great round forehead, fat cheeks, and not much muzzle yet.
  add("head", 0.05, egg(at([0, 0.868, 0.49]), [0.132, 0.122, 0.126]));
  for (const s of [-1, 1]) {
    add("head", 0.04, egg(at([s * 0.064, 0.805, 0.53]), [0.076, 0.07, 0.084]));
    add("head", 0.022, egg(at([s * 0.05, 0.915, 0.57]), [0.034, 0.015, 0.028]));
    // The lips, which hang.
    add("head", 0.025, egg(at([s * 0.033, 0.777, 0.67]), [0.04, 0.043, 0.05]));
  }
  const bridge = at([0, 0.817, 0.58]);
  add("head", 0.035, capsule(bridge, at([0, 0.808, 0.72]), 0.056, 0.046));
  const chin = at([0, 0.744, 0.69]);
  add("jaw", 0.012, capsule(at([0, 0.752, 0.57]), chin, 0.042, 0.032));
  add("earL", 0.028, flap(1));
  add("earR", 0.028, flap(-1));

  for (const leg of LEGS) {
    const joint = [0, 1, 2, 3].map(i => DOG_JOINTS[`${leg}${i}`].at);
    const s = Math.sign(joint[0][0]);
    if (leg[0] === "F") {
      add(
        `${leg}0`,
        0.06,
        egg(at([s * 0.092, 0.475, 0.215]), [0.064, 0.115, 0.088]),
      );
      add(`${leg}0`, 0.04, capsule(joint[0], joint[1], 0.07, 0.062));
      add(`${leg}1`, 0.025, capsule(joint[1], joint[2], 0.058, 0.049));
      add(`${leg}2`, 0.02, capsule(joint[2], joint[3], 0.049, 0.049));
    } else {
      add(
        `${leg}0`,
        0.06,
        egg(at([s * 0.088, 0.46, -0.305]), [0.08, 0.135, 0.128], -0.4),
      );
      add(`${leg}1`, 0.075, capsule(joint[1], joint[2], 0.076, 0.045));
      add(`${leg}2`, 0.022, capsule(joint[2], joint[3], 0.043, 0.046));
    }
    const [px, , pz] = joint[3];
    const paw = `${leg}3`;
    // Paws it has yet to grow into.
    add(paw, 0.02, egg([px, 0.042, pz + 0.018], [0.062, 0.043, 0.07]));
    [-0.042, -0.0146, 0.0146, 0.042].forEach((dx, i) => {
      const out = i === 0 || i === 3 ? 0.058 : 0.078;
      add(paw, 0.008, egg([px + dx, 0.031, pz + out], [0.0205, 0.0285, 0.031]));
    });
  }

  // An otter's tail: thick where it starts, and tapering all the way.
  for (let i = 0; i < DOG_TAIL; i++) {
    const {at} = DOG_JOINTS[`tail${i}`];
    const r = (n: number): number => 0.043 - 0.024 * (n / DOG_TAIL);
    const end: P = [0, at[1] - 0.006, at[2] - TAIL_STEP];
    add(`tail${i}`, 0.02, capsule([0, at[1], at[2]], end, r(i), r(i + 1)));
  }
  return list;
}

const BUTTER = new THREE.Color(0xbd8f56);
const FOX = new THREE.Color(0x9c6733);
const CREAM = new THREE.Color(0xdcc197);
const DARK = new THREE.Color(0x3a2418);

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The whole dog: skin, colour, and a short fluffy coat. */
export function sculptDog(): THREE.BufferGeometry {
  const geo = drawSkin(
    shapes(),
    NAMES.length,
    DOG_EYE,
    0.0165,
    [-0.3, -0.03, -1.1],
    [0.3, 1.06, 0.84],
    // Looser than the cat's: a puppy's skin slides over what is under it.
    0.034,
  );
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const colour = new Float32Array(pos.count * 3);
  const fur = new Float32Array(pos.count * 4);
  const c = new THREE.Color();
  const n = new THREE.Vector3();
  const lie = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    // As it would be on the grown dog, which is what these were chosen on.
    const y = grown(pos.getY(i));
    const z = pos.getZ(i);
    const side = Math.abs(x);
    n.fromBufferAttribute(nor, i);
    const w = Math.sin(x * 13 + z * 9) * 0.5 + Math.sin(y * 19 - z * 12) * 0.5;

    const isTail = z < -0.5 && y > 0.48;
    const isHead = z > 0.38 && y > 0.68;
    const isEar = isHead && side > 0.108 && z < 0.56;
    const isLeg = !isTail && y < 0.36 && side > 0.04;

    // Darkest along the back, palest underneath: every yellow Labrador.
    let fox = smooth(0.52, 0.72, y + n.y * 0.06 + w * 0.02) * 0.6;
    let cream = smooth(0.1, 0.85, -n.y + w * 0.1) * 0.85;
    let dark = 0;
    let len = 0.015;
    lie.set(0, -0.5, -1);
    if (isTail) {
      fox = 0.35 + n.y * 0.25;
      len = 0.018;
      lie.set(0, -0.2, -1);
    } else if (isEar) {
      fox = 0.85 + w * 0.1;
      cream = 0;
      len = 0.008;
      lie.set(0, -1, 0);
    } else if (isHead) {
      fox = 0.3 * smooth(0.84, 0.94, y);
      const muzzle = smooth(0.585, 0.65, z);
      cream = Math.max(cream, 0.45 * muzzle);
      // Dark lips, and dark rims to the eyes.
      const lip =
        1 - smooth(0.004, 0.013, Math.abs(y - 0.744 + muzzle * 0.004));
      dark = lip * smooth(0.575, 0.605, z) * 0.75;
      const eye = Math.hypot(
        side - DOG_EYE.x,
        y - DOG_DROP - DOG_EYE.y,
        z - DOG_EYE.z,
      );
      dark = Math.max(dark, 1 - smooth(0.039, 0.049, eye));
      lie.set(x * 1.6, (y - 0.8) * 0.9, z - 0.78);
      len = 0.006 + 0.012 * smooth(0.58, 0.42, z);
    } else if (isLeg) {
      fox *= 0.6;
      cream = Math.max(cream, smooth(0.2, 0.9, -n.x * Math.sign(x)) * 0.6);
      cream = Math.max(cream, 0.5 * (1 - smooth(0.06, 0.13, y)));
      len = 0.007 + 0.012 * smooth(0.1, 0.36, y);
      // Fringed down the backs of them.
      len += 0.012 * smooth(0.3, 0.9, -n.z) * smooth(0.18, 0.32, y);
      lie.set(0, -1, -0.25);
    } else {
      const bib = smooth(0.24, 0.34, z) * (1 - smooth(0.58, 0.7, y));
      cream = Math.max(cream, bib * 0.75);
      len = 0.015 + 0.01 * bib + 0.008 * smooth(0.4, 0.9, -n.y);
    }

    c.copy(BUTTER)
      .lerp(FOX, Math.max(0, Math.min(1, fox)))
      .lerp(CREAM, Math.max(0, Math.min(1, cream)))
      .lerp(DARK, dark)
      .toArray(colour, i * 3);
    lie.addScaledVector(n, -lie.dot(n));
    if (lie.lengthSq() > 1e-6) {
      lie.normalize();
    }
    // Fluff, more than fur.
    len *= isHead ? 1.2 : 1.45;
    fur.set([lie.x, lie.y, lie.z, len * (1 - dark * 0.8)], i * 4);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colour, 3));
  geo.setAttribute("fur", new THREE.BufferAttribute(fur, 4));
  return geo;
}
