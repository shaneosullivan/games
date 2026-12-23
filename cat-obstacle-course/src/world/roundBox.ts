import * as THREE from "three";

/**
 * A box with its edges rounded off.
 *
 * Three's own has three hundred triangles in it and shares no corners between
 * them. This has a hundred and eight and looks the same, and most of the house
 * is made of these.
 */
export function roundBox(
  w: number,
  h: number,
  depth: number,
  r: number,
): THREE.BufferGeometry {
  const half = [w / 2, h / 2, depth / 2];
  const position: Array<number> = [];
  const normal: Array<number> = [];
  const index: Array<number> = [];
  for (let axis = 0; axis < 3; axis++) {
    const [a, b] = [(axis + 1) % 3, (axis + 2) % 3];
    const steps = (k: number) => [-half[k], -half[k] + r, half[k] - r, half[k]];
    for (const side of [-1, 1]) {
      const first = position.length / 3;
      for (const v of steps(b)) {
        for (const u of steps(a)) {
          const p = [0, 0, 0];
          p[axis] = side * half[axis];
          p[a] = u;
          p[b] = v;
          // The nearest place a ball of this size could be, inside the box.
          const c = p.map((x, k) => {
            const most = half[k] - r;
            return Math.max(-most, Math.min(most, x));
          });
          const n = p.map((x, k) => x - c[k]);
          const long = Math.hypot(...n);
          for (let k = 0; k < 3; k++) {
            normal.push(n[k] / long);
            position.push(c[k] + (n[k] / long) * r);
          }
        }
      }
      for (let j = 0; j < 3; j++) {
        for (let i = 0; i < 3; i++) {
          const q = first + j * 4 + i;
          const quad = [q, q + 1, q + 5, q, q + 5, q + 4];
          index.push(...(side > 0 ? quad : quad.reverse()));
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geo.setIndex(index);
  return geo;
}
