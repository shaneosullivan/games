import * as THREE from "three";

/** A soft bump: 1 in the middle of it and nothing `wide` away. */
const bump = (n: THREE.Vector3, at: THREE.Vector3, wide: number): number =>
  Math.exp(-(n.distanceToSquared(at) / (wide * wide)));

const CHEEKS = [-1, 1].map(s => new THREE.Vector3(s * 0.6, -0.3, 0.74));
const EYES = [-1, 1].map(s => new THREE.Vector3(s * 0.4, 0.05, 0.91));
const CHIN = new THREE.Vector3(0, -0.86, 0.5);
const BROW = new THREE.Vector3(0, 0.55, 0.83);

/** How far out its face is, in the direction of `n`. */
function reach(n: THREE.Vector3, into: THREE.Vector3): THREE.Vector3 {
  let r = 1;
  for (const cheek of CHEEKS) {
    r += 0.09 * bump(n, cheek, 0.42);
  }
  for (const eye of EYES) {
    r -= 0.045 * bump(n, eye, 0.26);
  }
  r += 0.05 * bump(n, CHIN, 0.32) + 0.05 * bump(n, BROW, 0.6);
  return into.set(n.x * 0.6 * r, n.y * 0.6 * r, n.z * 0.56 * r);
}

/** Where on the skin of its face something goes: across and up, from the
 *  middle, as shares of the way round. */
export function onFace(x: number, y: number): THREE.Vector3 {
  const n = new THREE.Vector3(x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y)));
  return reach(n, new THREE.Vector3());
}

/** A head, with cheeks. */
export function headShape(): THREE.BufferGeometry {
  return shaped(() => 0);
}

/** Its hair: the same head, a little further out where there is hair and a
 *  little further in where there is not, so that it ends in a soft line. */
export function hairShape(): THREE.BufferGeometry {
  return shaped(n => {
    // High at the front, with a dip in the middle, and low at the back.
    const front = 0.62 - 0.09 * Math.cos(n.x * 7);
    const line = n.z > 0 ? front * Math.min(1, n.z * 1.5) : n.z * 0.62;
    const share = THREE.MathUtils.smoothstep(n.y - line, -0.07, 0.12);
    // Combed, more or less.
    const locks = 0.008 * Math.sin(Math.atan2(n.x, n.z) * 22 + n.y * 5);
    return -0.05 + share * (0.1 + locks);
  });
}

function shaped(more: (n: THREE.Vector3) => number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 56, 40);
  const at = geo.attributes.position;
  const n = new THREE.Vector3();
  const p = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    n.fromBufferAttribute(at, i).normalize();
    reach(n, p).multiplyScalar(1 + more(n));
    at.setXYZ(i, p.x, p.y, p.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Something round that gets fatter and thinner along its length: a tummy, an
 *  arm, a leg. `rings` are heights and how far out it is at each. */
export function turned(
  rings: ReadonlyArray<readonly [number, number]>,
  deep = 1,
): THREE.BufferGeometry {
  const curve = new THREE.SplineCurve(
    rings.map(([y, r]) => new THREE.Vector2(r, y)),
  );
  const line = curve
    .getPoints(28)
    .map(p => new THREE.Vector2(Math.max(0.0001, p.x), p.y));
  const geo = new THREE.LatheGeometry(line, 28);
  geo.scale(1, 1, deep);
  return geo;
}

/** A wisp, along these points, that comes to nothing at the end. */
export function wisp(
  points: ReadonlyArray<readonly [number, number, number]>,
  thick: number,
): THREE.BufferGeometry {
  const path = new THREE.CatmullRomCurve3(
    points.map(p => new THREE.Vector3(...p)),
  );
  const [long, round] = [14, 7];
  const geo = new THREE.TubeGeometry(path, long, thick, round);
  const at = geo.attributes.position;
  const mid = new THREE.Vector3();
  const p = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    const t = Math.floor(i / (round + 1)) / long;
    path.getPointAt(t, mid);
    p.fromBufferAttribute(at, i).sub(mid);
    p.multiplyScalar(1 - t * 0.85).add(mid);
    at.setXYZ(i, p.x, p.y, p.z);
  }
  geo.computeVertexNormals();
  return geo;
}
