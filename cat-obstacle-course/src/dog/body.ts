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
 * A yellow Labrador, sculpted the way the cat is (see cat/sculpt.ts): soft
 * shapes melted together, and one skin drawn round them.
 *
 * Built to the cat's scale — feet at y = 0, nose toward +z, about one unit
 * long — and drawn bigger, so that both can use the same skeleton of names
 * and the same legs.
 */
export const DOG_TAIL = 7;
const TAIL_STEP = 0.075;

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

const NAMES = Object.keys(DOG_JOINTS);

export const DOG_EYE: Eye = {x: 0.061, y: 0.858, z: 0.598, r: 0.027};

/** An ear: a soft flap folded over at the top and hanging by the cheek. */
function flap(side: number): Shape["distance"] {
  const leaf = egg([0, 0, 0], [0.021, 0.106, 0.06]);
  const c = Math.cos(side * 0.2);
  const s = Math.sin(side * 0.2);
  return (x, y, z) => {
    const dx = x - side * 0.134;
    const dy = y - 0.832;
    const dz = z - 0.482 - dy * 0.12;
    const rx = dx * c + dy * s;
    const ry = dy * c - dx * s;
    // Broad at the fold and coming to a rounded point.
    return leaf(rx, ry, dz / (1 + ry * 4.2));
  };
}

function shapes(): Array<Shape> {
  const list: Array<Shape> = [];
  const add = (bone: string, blend: number, distance: Shape["distance"]) => {
    list.push({bone: NAMES.indexOf(bone), blend, distance});
  };

  // Barrel-chested, level along the back, and only a little tucked up behind.
  add("hips", 0.07, egg([0, 0.525, -0.35], [0.132, 0.142, 0.155]));
  add("spine", 0.08, egg([0, 0.515, -0.1], [0.144, 0.155, 0.25]));
  add("chest", 0.08, egg([0, 0.485, 0.14], [0.156, 0.19, 0.21]));
  add("chest", 0.06, egg([0, 0.47, 0.27], [0.105, 0.145, 0.095]));
  add("neck", 0.07, capsule([0, 0.57, 0.27], [0, 0.78, 0.44], 0.128, 0.094));

  // A broad flat skull, a stop between the eyes, and a square muzzle.
  add("head", 0.05, egg([0, 0.855, 0.49], [0.124, 0.098, 0.125]));
  for (const s of [-1, 1]) {
    add("head", 0.04, egg([s * 0.058, 0.81, 0.52], [0.07, 0.068, 0.09]));
    add("head", 0.022, egg([s * 0.05, 0.902, 0.575], [0.036, 0.017, 0.03]));
    // The lips, which hang.
    add("head", 0.025, egg([s * 0.032, 0.775, 0.68], [0.038, 0.044, 0.072]));
  }
  add("head", 0.04, capsule([0, 0.82, 0.58], [0, 0.812, 0.72], 0.06, 0.047));
  add("jaw", 0.012, capsule([0, 0.752, 0.57], [0, 0.742, 0.69], 0.04, 0.03));
  add("earL", 0.028, flap(1));
  add("earR", 0.028, flap(-1));

  for (const leg of LEGS) {
    const at = [0, 1, 2, 3].map(i => DOG_JOINTS[`${leg}${i}`].at);
    const s = Math.sign(at[0][0]);
    if (leg[0] === "F") {
      add(`${leg}0`, 0.06, egg([s * 0.092, 0.475, 0.215], [0.06, 0.14, 0.09]));
      add(`${leg}0`, 0.04, capsule(at[0], at[1], 0.068, 0.056));
      add(`${leg}1`, 0.025, capsule(at[1], at[2], 0.052, 0.038));
      add(`${leg}2`, 0.02, capsule(at[2], at[3], 0.039, 0.041));
    } else {
      add(
        `${leg}0`,
        0.06,
        egg([s * 0.088, 0.45, -0.305], [0.074, 0.17, 0.132], -0.4),
      );
      add(`${leg}1`, 0.075, capsule(at[1], at[2], 0.074, 0.036));
      add(`${leg}2`, 0.022, capsule(at[2], at[3], 0.034, 0.037));
    }
    const [px, , pz] = at[3];
    const paw = `${leg}3`;
    add(paw, 0.02, egg([px, 0.036, pz + 0.018], [0.049, 0.036, 0.06]));
    [-0.034, -0.0118, 0.0118, 0.034].forEach((dx, i) => {
      const out = i === 0 || i === 3 ? 0.05 : 0.067;
      add(paw, 0.008, egg([px + dx, 0.026, pz + out], [0.0165, 0.0235, 0.027]));
    });
  }

  // An otter's tail: thick where it starts, and tapering all the way.
  for (let i = 0; i < DOG_TAIL; i++) {
    const {at} = DOG_JOINTS[`tail${i}`];
    const r = (n: number): number => 0.045 - 0.026 * (n / DOG_TAIL);
    const end: P = [0, at[1] - 0.006, at[2] - TAIL_STEP];
    add(`tail${i}`, 0.02, capsule([0, at[1], at[2]], end, r(i), r(i + 1)));
  }
  return list;
}

const BUTTER = new THREE.Color(0xb98a52);
const FOX = new THREE.Color(0x925c2b);
const CREAM = new THREE.Color(0xd9bd92);
const DARK = new THREE.Color(0x3a2418);

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The whole dog: skin, colour, and a short thick coat. */
export function sculptDog(): THREE.BufferGeometry {
  const geo = drawSkin(
    shapes(),
    NAMES.length,
    DOG_EYE,
    0.0165,
    [-0.3, -0.03, -1.1],
    [0.3, 1.06, 0.84],
    // Looser than the cat's: a big dog's skin slides over what is under it.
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
    const y = pos.getY(i);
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
      const muzzle = smooth(0.6, 0.7, z);
      cream = Math.max(cream, 0.45 * muzzle);
      // Dark lips, and dark rims to the eyes.
      const lip =
        1 - smooth(0.004, 0.013, Math.abs(y - 0.744 + muzzle * 0.004));
      dark = lip * smooth(0.58, 0.63, z) * 0.75;
      const eye = Math.hypot(side - DOG_EYE.x, y - DOG_EYE.y, z - DOG_EYE.z);
      dark = Math.max(dark, 1 - smooth(0.03, 0.041, eye));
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
    fur.set([lie.x, lie.y, lie.z, len * (1 - dark * 0.8)], i * 4);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colour, 3));
  geo.setAttribute("fur", new THREE.BufferAttribute(fur, 4));
  return geo;
}
