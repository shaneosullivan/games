import * as THREE from "three";

// The same thing in far fewer triangles, for when only its outline is wanted,
// as for a shadow.
//
// Space is cut into little cubes, and all the corners in one of them are taken
// to be the one nearest the middle of it. Most triangles come to nothing that
// way, and those that are left are between corners that were there already: so
// it is only another list of which to join, and whatever bends or flaps in
// the real one does in this one too.

const made = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/** `cube` is how big they are, in whatever it is measured in. It is worked out
 *  once for each. What the card has the only copy of comes back as it is. */
export function roughOf(
  whole: THREE.BufferGeometry,
  cube: number,
): THREE.BufferGeometry {
  let rough = made.get(whole);
  if (!rough) {
    rough = thin(whole, cube);
    made.set(whole, rough);
    if (rough !== whole) {
      const mine = rough;
      whole.addEventListener("dispose", () => mine.dispose());
    }
  }
  return rough;
}

/** As above, and not kept: for whoever makes something else of it. */
export function thin(
  whole: THREE.BufferGeometry,
  cube: number,
): THREE.BufferGeometry {
  const {index} = whole;
  const at = whole.attributes.position;
  const kept = at instanceof THREE.InterleavedBufferAttribute || at.array;
  if (!kept || (index && !index.array) || whole.drawRange.count !== Infinity) {
    return whole;
  }
  whole.computeBoundingSphere();
  whole.computeBoundingBox();
  const {min, max} = whole.boundingBox!;
  const wide = Math.ceil((max.x - min.x) / cube) + 1;
  const tall = Math.ceil((max.y - min.y) / cube) + 1;
  /** Which corner each cube has come down to, and how far that is from the
   *  middle of it; and which cube each corner is in. */
  const best = new Map<number, {corner: number; off: number}>();
  const cubes = new Array<number>(at.count);
  for (let k = 0; k < at.count; k++) {
    const x = (at.getX(k) - min.x) / cube;
    const y = (at.getY(k) - min.y) / cube;
    const z = (at.getZ(k) - min.z) / cube;
    const [i, j, l] = [Math.floor(x), Math.floor(y), Math.floor(z)];
    const key = i + wide * (j + tall * l);
    cubes[k] = key;
    const [dx, dy, dz] = [x - i - 0.5, y - j - 0.5, z - l - 0.5];
    const off = dx * dx + dy * dy + dz * dz;
    const was = best.get(key);
    if (!was || off < was.off) {
      best.set(key, {corner: k, off});
    }
  }
  const joins: Array<number> = [];
  const had = new Set<number>();
  const count = index ? index.count : at.count;
  for (let k = 0; k + 2 < count; k += 3) {
    const [a, b, c] = [0, 1, 2].map(n => {
      const corner = index ? index.getX(k + n) : k + n;
      return best.get(cubes[corner])!.corner;
    });
    if (a === b || b === c || c === a) {
      continue;
    }
    // Seen from either side it is the same one.
    const low = Math.min(a, b, c);
    const high = Math.max(a, b, c);
    const key = (low * at.count + (a + b + c - low - high)) * at.count + high;
    if (!had.has(key)) {
      had.add(key);
      joins.push(a, b, c);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list] of Object.entries(whole.attributes)) {
    g.setAttribute(name, list);
  }
  // And the other ways it can lie, or what is folded up in the real one would be
  // spread out in this: a unicorn's wings are.
  const {position} = whole.morphAttributes;
  if (position) {
    g.morphAttributes.position = position;
    g.morphTargetsRelative = whole.morphTargetsRelative;
  }
  g.setIndex(joins);
  g.boundingSphere = whole.boundingSphere;
  return g;
}
