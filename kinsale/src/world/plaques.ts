import * as THREE from "three";
import {sendPicture} from "../render/builder";
import {BECKONS} from "../config";

// Things with writing on them that open up and say more when they are tapped.
// Whatever builds one leaves it here, and core/flyCamera.ts asks about each tap.

/** What there is to read. The words are in ui/plaque.ts. */
export type Reading = "remembrance" | "steel" | "kathleen";

interface Out {
  x: number;
  z: number;
}

interface Board {
  middle: THREE.Vector3;
  /** The way it faces. */
  out: Out;
  /** How far it leans back from upright, radians, if it does. */
  back?: number;
  wide: number;
  tall: number;
}

interface Plaque extends Board {
  what: Reading;
  /** What there is round the edge of it, for somebody who is near. */
  glow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
}

/** From further off than this, metres, a tap is not meant for one. */
const NEAR = 30;
/** Fingers are wide: this much more counts all round it, and as much again for
 *  each metre away. */
const ROUND = {first: 0.05, each: 0.02};

const all: Array<Plaque> = [];

/** Straight out of a board that leans back, and up the face of it. */
export function leant(
  {x, z}: Out,
  back: number,
): {out: THREE.Vector3; up: THREE.Vector3} {
  const [c, s] = [Math.cos(back), Math.sin(back)];
  return {
    out: new THREE.Vector3(x * c, s, z * c),
    up: new THREE.Vector3(-x * s, c, -z * s),
  };
}

/** The light round the edge of one. `shapes` are the boards that it is made of:
 *  left, top, right and bottom, as shares of all of it. */
export function glowRound(
  {middle, out, back = 0, wide, tall}: Board,
  shapes: ReadonlyArray<readonly [number, number, number, number]>,
): Plaque["glow"] {
  const {round, colour} = BECKONS;
  const [w, h] = [wide + round * 2, tall + round * 2];
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  const dots = canvas.width / w;
  canvas.height = Math.round(h * dots);
  const c = canvas.getContext("2d")!;
  const path = new Path2D();
  for (const [l, t, r, b] of shapes) {
    path.roundRect(
      (round + l * wide) * dots,
      (round + t * tall) * dots,
      (r - l) * wide * dots,
      (b - t) * tall * dots,
      0.04 * dots,
    );
  }
  c.fillStyle = c.shadowColor = colour;
  for (const soft of [0.17, 0.08, 0.03]) {
    c.shadowBlur = soft * dots;
    c.fill(path);
  }
  c.lineWidth = 0.035 * dots;
  c.strokeStyle = colour;
  c.stroke(path);
  // Only the edge: the writing is to be read.
  c.globalCompositeOperation = "destination-out";
  c.shadowBlur = 0;
  c.fill(path);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  sendPicture(map);
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    }),
  );
  // Brighter than anything the sun is on.
  glow.material.color.setScalar(1.8);
  glow.position.copy(middle).addScaledVector(leant(out, back).out, 0.02);
  glow.rotation.set(-back, Math.atan2(out.x, out.z), 0, "YXZ");
  glow.visible = false;
  return glow;
}

let time = 0;

export const plaques = {
  add(plaque: Plaque): void {
    all.push(plaque);
  },

  /** They glow for whoever is by them, as nothing else says that a sign can be
   *  tapped. */
  update({x, z}: THREE.Vector3, dt: number): void {
    const {from, full, bright, every} = BECKONS;
    time += dt;
    const wave = 0.5 - 0.5 * Math.cos((time / every) * Math.PI * 2);
    for (const {middle, glow} of all) {
      const far = Math.hypot(x - middle.x, z - middle.z);
      const near = 1 - THREE.MathUtils.smoothstep(far, full, from);
      glow.visible = near > 0;
      glow.material.opacity = near * THREE.MathUtils.lerp(...bright, wave);
    }
  },

  /** Whichever is that way, seen from its front, or null. */
  hit(eye: THREE.Vector3, ray: THREE.Vector3): Reading | null {
    for (const {what, middle, out, back = 0, wide, tall} of all) {
      const face = leant(out, back);
      const facing = ray.dot(face.out);
      if (facing > -0.05) {
        continue;
      }
      const to = middle.clone().sub(eye);
      const far = to.dot(face.out) / facing;
      if (far < 0 || far > NEAR) {
        continue;
      }
      const more = ROUND.first + ROUND.each * far;
      const off = ray.clone().multiplyScalar(far).sub(to);
      const across = off.x * out.z - off.z * out.x;
      const up = off.dot(face.up);
      if (
        Math.abs(across) < wide / 2 + more &&
        Math.abs(up) < tall / 2 + more
      ) {
        return what;
      }
    }
    return null;
  },
};
