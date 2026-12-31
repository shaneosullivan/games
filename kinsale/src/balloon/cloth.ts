import * as THREE from "three";
import {BALLOON} from "../config";
import {dress} from "../render/lit";

// The cloth of a balloon, what hangs from it, and how it comes down. Full of
// warm air it stands up over the basket. As that goes out of it, the top nods
// over to one side, and it ends up lying on the ground in folds. The strings
// are tied to the edge of it whatever it does.

const {lerp, clamp, smoothstep} = THREE.MathUtils;

/** Half as wide as it is at each height, from the mouth to the crown. */
const PROFILE = new THREE.CatmullRomCurve3(
  BALLOON.shape.profile.map(([r, y]) => new THREE.Vector3(r, y, 0)),
);
const RINGS = 36;
const ROUND = BALLOON.shape.gores * 4;
const RING = Array.from({length: RINGS + 1}, (_, j) => {
  const {x: r, y} = PROFILE.getPointAt(j / RINGS);
  return {r, y};
});
const MOUTH = RING[0];
/** The one that Biscuit's ears are on. */
const EARS = RING.findIndex(({y}) => y > BALLOON.ears.at[1] - 1.7);

/** Going round it: how far across, and how far to the front. */
const TURN = Array.from({length: ROUND + 1}, (_, i) => {
  const a = (i / ROUND) * Math.PI * 2;
  const bulge = Math.abs(Math.sin((a * BALLOON.shape.gores) / 2));
  // The middle of the picture is at the front, which is south, and it goes to
  // the right for somebody who is looking at it.
  return {a, x: -Math.sin(a), z: -Math.cos(a), bulge};
});

function blank(): THREE.BufferGeometry {
  const uv: Array<number> = [];
  const faces: Array<number> = [];
  for (let j = 0; j <= RINGS; j++) {
    for (let i = 0; i <= ROUND; i++) {
      uv.push(i / ROUND, j / RINGS);
      if (i < ROUND && j < RINGS) {
        const k = j * (ROUND + 1) + i;
        faces.push(k, k + 1, k + ROUND + 1);
        faces.push(k + 1, k + ROUND + 2, k + ROUND + 1);
      }
    }
  }
  const made = new THREE.BufferGeometry();
  made.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array((uv.length / 2) * 3), 3),
  );
  made.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  made.setIndex(faces);
  // Wherever it is lying, so that nobody has to ask again.
  made.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 6, 0), 30);
  return made;
}

/** From each corner of the frame round the burner, to the edge of the mouth:
 *  where on the frame, and how far round. */
const TIES: ReadonlyArray<readonly [number, number, number]> = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
].flatMap(([s, t]) => {
  const round = Math.atan2(-s, -t);
  return [-Math.PI / 4, 0, Math.PI / 4].map(
    off => [s * 0.36, t * 0.36, round + off] as const,
  );
});

/** The ground about where it comes down, in its own directions and measured
 *  from the bottom of the basket. */
export type Lie = (x: number, z: number) => number;

/** That is asked for once at each of these, as it is a lot to ask. */
class Bed {
  /** The way it falls, across the ground. */
  dx = 0;
  dz = -1;
  private readonly heights = new Float32Array(9 * 13);

  /** On whichever side there is the most room and the ground is flattest. */
  choose(lie: Lie): void {
    let best = Infinity;
    for (let k = 0; k < 12; k++) {
      // Away from the front if it makes no odds, for the picture to be on top.
      const a = Math.PI + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6);
      const [dx, dz] = [Math.sin(a), Math.cos(a)];
      let rough = k * 0.04;
      for (const far of [3, 6, 10, 14, 18]) {
        for (const side of [-4, 0, 4]) {
          rough += Math.abs(lie(dx * far + dz * side, dz * far - dx * side));
        }
      }
      if (rough < best) {
        best = rough;
        [this.dx, this.dz] = [dx, dz];
      }
    }
    for (let j = 0; j < 13; j++) {
      for (let i = 0; i < 9; i++) {
        const [far, side] = [j * 2 - 2, i * 2.5 - 10];
        this.heights[j * 9 + i] = lie(
          this.dx * far + this.dz * side,
          this.dz * far - this.dx * side,
        );
      }
    }
  }

  at(far: number, side: number): number {
    const u = clamp((side + 10) / 2.5, 0, 7.999);
    const v = clamp((far + 2) / 2, 0, 11.999);
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const h = this.heights;
    const k = j * 9 + i;
    return lerp(
      lerp(h[k], h[k + 1], u - i),
      lerp(h[k + 9], h[k + 10], u - i),
      v - j,
    );
  }
}

export class Cloth {
  /** All of it, to go over the basket. */
  readonly group = new THREE.Group();
  /** What sways, about the burner. */
  private readonly over = new THREE.Group();
  private readonly mesh: THREE.Mesh;
  private readonly strings: THREE.Mesh;
  private readonly ears = new THREE.Group();
  private readonly bed = new Bed();
  private readonly spare = new THREE.Vector3();
  private readonly foot = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly aside = new THREE.Vector3();
  private readonly tilt = new THREE.Vector3();
  /** How far down it was last drawn, from 0 to 1. */
  private down = -1;

  constructor(cloth: THREE.Material, ears: ReadonlyArray<THREE.Object3D>) {
    this.mesh = new THREE.Mesh(blank(), cloth);
    const ropes = new THREE.BufferGeometry();
    ropes.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(TIES.length * 8 * 3), 3),
    );
    ropes.setIndex(
      TIES.flatMap((_, n) =>
        [0, 1, 2, 3].flatMap(k => {
          const [a, b] = [n * 8 + k, n * 8 + ((k + 1) % 4)];
          return [a, b, a + 4, b, b + 4, a + 4];
        }),
      ),
    );
    ropes.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 0), 8);
    this.strings = new THREE.Mesh(
      ropes,
      dress(
        new THREE.MeshStandardMaterial({
          color: 0xe9dfc6,
          roughness: 0.9,
          side: THREE.DoubleSide,
        }),
      ),
    );
    this.over.position.y = BALLOON.burner;
    this.mesh.position.y = -BALLOON.burner;
    // Most have none, and to add nothing at all is a mistake to three.
    if (ears.length > 0) {
      this.ears.add(...ears);
    }
    this.over.add(this.mesh, this.ears);
    this.group.add(this.over, this.strings);
    this.update(0, 0, 0);
  }

  /** Before it starts to come down. */
  land(lie: Lie): void {
    this.bed.choose(lie);
  }

  /** `down` is how much of the air has gone out of it, the next two are how it
   *  leans, radians, and `wobble` is how far in at the sides it is. */
  update(down: number, leanX: number, leanZ: number, wobble = 0): void {
    const held = 1 - smoothstep(down, 0, 0.4);
    this.over.rotation.set(leanX * held, 0, leanZ * held);
    this.over.scale.set(1 - wobble, 1 + wobble * 0.6, 1 - wobble);
    this.over.updateMatrix();
    if (down !== this.down) {
      this.down = down;
      this.shape(down);
    }
    this.tie();
  }

  private shape(down: number): void {
    const {bed, mesh} = this;
    const {dx, dz} = bed;
    const {bulge, folds} = BALLOON.shape;
    const {mouth, short, spread, thick, sags} = BALLOON.crumple;
    const at = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    const out = at.array as Float32Array;
    // The mouth comes down over the side of the basket and lies beside it.
    const drop = smoothstep(down, 0.35, 0.95);
    let far = mouth.out * drop;
    let high = lerp(MOUTH.y, mouth.high, drop);
    const flat = smoothstep(down, 0.45, 1);
    const limp = smoothstep(down, 0, 0.55);
    let k = 0;
    for (let j = 0; j <= RINGS; j++) {
      const {r, y} = RING[j];
      const s = j / RINGS;
      // The top nods first, and the rest goes after it.
      const bend =
        (smoothstep(down * (1 + sags) - sags * (1 - s), 0, 0.85) * Math.PI) / 2;
      const [sin, cos] = [Math.sin(bend), Math.cos(bend)];
      if (j > 0) {
        const step = (y - RING[j - 1].y) * lerp(1, short, limp);
        // Straight on up at the crown, where it is nearly flat.
        far += sin * step;
        high += cos * step;
      }
      if (j === EARS && this.ears.children.length) {
        this.perch(far, high, bend, down);
      }
      for (const turn of TURN) {
        // Loose, it hangs in folds that go up it, and creases that go over it.
        const fold =
          Math.sin(turn.a * 9 + s * 5) * 0.6 +
          Math.sin(turn.a * 17 - s * 14 + 2) * 0.4;
        const wide = r * (1 + bulge * turn.bulge + folds * limp * fold);
        const across = (turn.x * dz - turn.z * dx) * wide;
        const deep = (turn.x * dx + turn.z * dz) * wide;
        const side = across * lerp(1, spread, flat);
        // What is to the far side of it as it stands is on top as it lies, or
        // else underneath.
        const squash = deep * lerp(1, 0.1, flat);
        const f = far + cos * squash;
        let h = high - sin * squash;
        if (down > 0) {
          const crease =
            Math.abs(Math.sin(s * 26 + turn.a * 3) + fold) * 0.5 +
            0.5 * Math.abs(Math.sin(turn.a * 5 - s * 9));
          const top = deep < 0 ? 1 : 0.12;
          const edge = Math.sqrt(Math.max(0, 1 - (across / (wide || 1)) ** 2));
          const lies =
            bed.at(f, side) +
            0.03 +
            top * edge * thick * (0.35 + crease) * Math.min(1, r / 2.5);
          h = Math.max(lies, lerp(h, lies, flat));
        }
        out[k++] = dx * f + dz * side;
        out[k++] = h;
        out[k++] = dz * f - dx * side;
      }
    }
    at.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  }

  /** The ears go over with the part of it that they are on. */
  private perch(far: number, high: number, bend: number, down: number): void {
    const {ears, bed} = this;
    const {dx, dz} = bed;
    const lie = down > 0.5 ? Math.max(high, bed.at(far, 0) + 0.5) : high;
    ears.position.set(dx * far, lie - BALLOON.burner, dz * far);
    ears.quaternion.setFromAxisAngle(this.tilt.set(dz, 0, -dx), bend);
    // With nothing in them to keep them up.
    ears.scale.setScalar(1 - 0.45 * smoothstep(down, 0.3, 1));
  }

  /** Each string, from the frame to where the edge of the cloth is now. */
  private tie(): void {
    const {mesh, strings, over, spare, foot, along, aside} = this;
    const from = mesh.geometry.getAttribute("position");
    const at = strings.geometry.getAttribute("position");
    TIES.forEach(([x, z, round], n) => {
      const i = Math.round((round / (Math.PI * 2)) * ROUND);
      spare.fromBufferAttribute(from, ((i % ROUND) + ROUND) % ROUND);
      spare.y -= BALLOON.burner;
      spare.applyMatrix4(over.matrix);
      foot.set(x, BALLOON.burner - 0.1, z);
      along.subVectors(spare, foot).normalize();
      aside.set(-along.z, 0, along.x);
      if (aside.lengthSq() < 0.001) {
        aside.set(1, 0, 0);
      }
      aside.normalize().multiplyScalar(0.016);
      along.cross(aside);
      for (let k = 0; k < 4; k++) {
        const side = k % 2 ? along : aside;
        const s = k < 2 ? 1 : -1;
        at.setXYZ(
          n * 8 + k,
          foot.x + side.x * s,
          foot.y + side.y * s,
          foot.z + side.z * s,
        );
        at.setXYZ(
          n * 8 + k + 4,
          spare.x + side.x * s,
          spare.y + side.y * s,
          spare.z + side.z * s,
        );
      }
    });
    at.needsUpdate = true;
    strings.geometry.computeVertexNormals();
  }

  /** For looking at from outside: where each string ends, and the edge there.
   *  How far apart the worst of them are, metres. */
  get loose(): number {
    const {mesh, strings, over, spare, foot} = this;
    const edge = mesh.geometry.getAttribute("position");
    const at = strings.geometry.getAttribute("position");
    let most = 0;
    TIES.forEach((_, n) => {
      foot
        .fromBufferAttribute(at, n * 8 + 4)
        .add(spare.fromBufferAttribute(at, n * 8 + 6))
        .multiplyScalar(0.5);
      let least = Infinity;
      for (let i = 0; i < ROUND; i++) {
        spare.fromBufferAttribute(edge, i);
        spare.y -= BALLOON.burner;
        least = Math.min(
          least,
          spare.applyMatrix4(over.matrix).distanceTo(foot),
        );
      }
      most = Math.max(most, least);
    });
    return most;
  }

  /** Where the top of it is lying, from the basket. */
  crown(out: THREE.Vector3): THREE.Vector3 {
    return out.fromBufferAttribute(
      this.mesh.geometry.getAttribute("position"),
      RINGS * (ROUND + 1),
    );
  }
}
