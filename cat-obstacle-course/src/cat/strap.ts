import * as THREE from "three";

/** Where a strap goes: the middle of the neck there, which way the neck runs
 *  through it, half how wide it is, and how far it stands off the skin. */
export interface Fit {
  middle: THREE.Vector3;
  along: THREE.Vector3;
  half: number;
  proud: number;
  /** How much of the fur it lies on top of, and does not sink into. */
  over?: number;
}

/** A strap laid round the neck, just proud of the fur wherever that is, and
 *  the place at the front of it where the tag hangs. */
export function strapRound(
  skin: THREE.BufferGeometry,
  {middle, along, half, proud, over = 0}: Fit,
): {strap: THREE.BufferGeometry; front: THREE.Vector3} {
  const side = new THREE.Vector3(1, 0, 0);
  const fore = new THREE.Vector3().crossVectors(side, along);
  const STEPS = 48;
  const far = new Array<number>(STEPS).fill(0);
  const p = new THREE.Vector3();
  const at = skin.attributes.position;
  const {normal, fur} = skin.attributes;
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i).sub(middle);
    if (Math.abs(p.dot(along)) > half || p.lengthSq() > 0.05) {
      continue;
    }
    const x = p.dot(side);
    const y = p.dot(fore);
    const turn = Math.atan2(y, x) / (Math.PI * 2) + 1;
    const n = Math.round(turn * STEPS) % STEPS;
    let r = Math.hypot(x, y);
    if (over > 0) {
      p.fromBufferAttribute(normal, i);
      const out = (p.dot(side) * x + p.dot(fore) * y) / Math.max(r, 1e-6);
      r += Math.max(0, out) * fur.getW(i) * over;
    }
    far[n] = Math.max(far[n], r);
  }
  const near = (i: number): number => far[(i + STEPS) % STEPS];
  const line = far.map((_, i) => {
    // Pulled straight across any hollow, as a strap is.
    const r = Math.max(near(i - 1), near(i), near(i + 1)) + proud;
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
        .addScaledVector(along, Math.sin(a) * half)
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
