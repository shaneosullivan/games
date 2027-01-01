import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {BAKERY} from "../config";

// What is thrown on a pizza. A handful is picked up with the finger and leaves it
// as fast as that was going, and each piece of it comes down by itself, on the
// pizza or not, and lies on whatever was there.

const MOST = 260;

/** One colour all over, and ready to be stuck to others. */
function part(
  shape: THREE.BufferGeometry,
  colour: number,
): THREE.BufferGeometry {
  const g = shape.index ? shape.toNonIndexed() : shape;
  g.deleteAttribute("uv");
  const c = new THREE.Color(colour);
  const many = g.getAttribute("position").count;
  const all = new Float32Array(many * 3);
  for (let k = 0; k < many; k++) {
    all.set([c.r, c.g, c.b], k * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(all, 3));
  return g;
}

const disc = (r: number, tall: number, at = 0): THREE.BufferGeometry =>
  new THREE.CylinderGeometry(r, r * 1.02, tall, 26).translate(
    0,
    at + tall / 2,
    0,
  );

const cut = (line: THREE.Shape, tall: number, at = 0): THREE.BufferGeometry =>
  new THREE.ExtrudeGeometry(line, {
    depth: tall * 0.5,
    bevelThickness: tall * 0.25,
    bevelSize: 0.0006,
    bevelSegments: 2,
    curveSegments: 12,
  })
    .rotateX(-Math.PI / 2)
    .translate(0, at + tall * 0.25, 0);

function crescent(out: number, inner: number): THREE.Shape {
  const s = new THREE.Shape();
  s.absarc(0, -out * 0.5, out, 0.5, Math.PI - 0.5, false);
  s.absarc(
    0,
    -out * 0.5 - (out - inner) * 0.8,
    inner,
    Math.PI - 0.72,
    0.72,
    true,
  );
  return s;
}

interface Kind {
  /** How many there are in a handful, how much room one takes up and how thick
   *  it lies, metres. */
  many: number;
  r: number;
  tall: number;
  make(): THREE.BufferGeometry;
}

const KINDS = {
  pepperoni: {
    many: 2,
    r: 0.0135,
    tall: 0.0024,
    make: () =>
      mergeGeometries([
        part(disc(0.0135, 0.0022), 0x9c2a1c),
        part(disc(0.0118, 0.0003, 0.0022), 0xb23a26),
        ...[0, 1, 2, 3, 4, 5, 6].map(k =>
          part(
            disc(0.0011 + 0.0005 * (k % 3), 0.0003, 0.0024).translate(
              Math.cos(k * 2.4) * 0.0035 * Math.sqrt(k + 0.3),
              0,
              Math.sin(k * 2.4) * 0.0035 * Math.sqrt(k + 0.3),
            ),
            0xe39a78,
          ),
        ),
      ]),
  },
  pineapple: {
    many: 3,
    r: 0.0105,
    tall: 0.006,
    make: () => {
      const s = new THREE.Shape();
      s.absarc(0, -0.014, 0.0225, 1.12, Math.PI - 1.12, false);
      s.absarc(0, -0.014, 0.0095, Math.PI - 1.12, 1.12, true);
      return part(cut(s, 0.0058), 0xf7cf3a);
    },
  },
  sweetcorn: {
    many: 9,
    r: 0.0037,
    tall: 0.0055,
    make: () =>
      mergeGeometries([
        part(
          new THREE.SphereGeometry(0.0034, 12, 9)
            .scale(1, 0.85, 1.2)
            .translate(0, 0.0028, 0),
          0xfacb28,
        ),
        part(
          new THREE.SphereGeometry(0.0016, 8, 6).translate(0, 0.0028, 0.0034),
          0xfdf0c0,
        ),
      ]),
  },
  avocado: {
    many: 2,
    r: 0.0125,
    tall: 0.0048,
    make: () =>
      mergeGeometries([
        part(cut(crescent(0.0175, 0.0135), 0.0042), 0x4e7a2c),
        part(cut(crescent(0.0165, 0.0133), 0.0046), 0xc7d975),
      ]),
  },
  ham: {
    many: 3,
    r: 0.0125,
    tall: 0.003,
    make: () => {
      const g = new THREE.BoxGeometry(0.021, 0.0016, 0.017, 9, 1, 7);
      const at = g.getAttribute("position");
      for (let k = 0; k < at.count; k++) {
        const [x, z] = [at.getX(k), at.getZ(k)];
        at.setY(
          k,
          at.getY(k) +
            0.0014 +
            0.0013 * Math.sin(x * 300) * Math.cos(z * 260) +
            10 * x * x,
        );
      }
      g.computeVertexNormals();
      return part(g, 0xf2a39d);
    },
  },
  tomatoes: {
    many: 2,
    r: 0.013,
    tall: 0.003,
    make: () =>
      mergeGeometries([
        part(disc(0.013, 0.0028), 0xcf2f22),
        part(disc(0.0113, 0.0002, 0.0028), 0xea6a50),
        ...[0, 1, 2, 3, 4].map(k => {
          const a = (k / 5) * Math.PI * 2;
          return part(
            new THREE.SphereGeometry(0.0031, 10, 6)
              .scale(1.25, 0.16, 0.8)
              .rotateY(-a)
              .translate(Math.cos(a) * 0.0068, 0.0029, Math.sin(a) * 0.0068),
            0xf2b04e,
          );
        }),
      ]),
  },
  chilli: {
    many: 5,
    r: 0.0055,
    tall: 0.0028,
    make: () =>
      mergeGeometries([
        part(
          new THREE.TorusGeometry(0.0042, 0.0014, 8, 20)
            .rotateX(Math.PI / 2)
            .translate(0, 0.0014, 0),
          0xd0211a,
        ),
        part(
          new THREE.SphereGeometry(0.001, 6, 5).translate(0.0022, 0.0012, 0),
          0xf6e6b0,
        ),
      ]),
  },
  mushrooms: {
    many: 3,
    r: 0.0115,
    tall: 0.0032,
    make: () => {
      const s = new THREE.Shape();
      s.moveTo(-0.0032, -0.011);
      s.lineTo(-0.003, -0.001);
      s.lineTo(-0.0115, -0.002);
      s.quadraticCurveTo(-0.0125, 0.0095, 0, 0.0102);
      s.quadraticCurveTo(0.0125, 0.0095, 0.0115, -0.002);
      s.lineTo(0.003, -0.001);
      s.lineTo(0.0032, -0.011);
      s.quadraticCurveTo(0, -0.0125, -0.0032, -0.011);
      const gills = new THREE.Shape();
      gills.moveTo(-0.0092, 0.0005);
      gills.quadraticCurveTo(0, 0.0042, 0.0092, 0.0005);
      gills.quadraticCurveTo(0, 0.0015, -0.0092, 0.0005);
      return mergeGeometries([
        part(cut(s, 0.003), 0xefe3cd),
        part(cut(gills, 0.0032), 0x8f7055),
      ]);
    },
  },
} satisfies Record<string, Kind>;

export type Topping = keyof typeof KINDS;
export const TOPPINGS = Object.keys(KINDS) as Array<Topping>;

interface Piece {
  kind: Topping;
  n: number;
  p: THREE.Vector3;
  v: THREE.Vector3;
  /** Which way round it is, and how it is turning over. */
  turn: number;
  roll: number;
  rolls: number;
  size: number;
  /** In the hand, and where in it. */
  held: THREE.Vector2 | null;
  still: boolean;
  /** How far above what is there it lies, on others. */
  up: number;
  on: boolean;
}

const lies = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const big = new THREE.Vector3();
const colour = new THREE.Color();
const BROWN = new THREE.Color(0xc98f63);
const BLACK = new THREE.Color(0x3b2c24);

export class Thrown {
  readonly group = new THREE.Group();
  readonly all: Array<Piece> = [];
  private readonly meshes = new Map<Topping, THREE.InstancedMesh>();

  constructor(
    /** How high it is there, and whether that is pizza. */
    private readonly floor: (x: number, z: number) => {y: number; on: boolean},
    private readonly landed: () => void,
  ) {}

  /** How many of them have come down on it. */
  many(kind: Topping): number {
    return this.all.filter(p => p.kind === kind && p.on).length;
  }

  private mesh(kind: Topping): THREE.InstancedMesh {
    let one = this.meshes.get(kind);
    if (!one) {
      one = new THREE.InstancedMesh(
        KINDS[kind].make(),
        new THREE.MeshPhysicalMaterial({
          vertexColors: true,
          roughness: 0.45,
          clearcoat: 0.25,
        }),
        MOST,
      );
      one.count = 0;
      one.castShadow = one.receiveShadow = true;
      one.frustumCulled = false;
      this.meshes.set(kind, one);
      this.group.add(one);
    }
    return one;
  }

  /** A handful. */
  take(kind: Topping, hand: THREE.Vector3): void {
    const {many, r} = KINDS[kind];
    const mesh = this.mesh(kind);
    for (let k = 0; k < many; k++) {
      let n = mesh.count;
      if (n === MOST) {
        // The first of them comes off again, from under all the rest.
        const old = this.all.findIndex(p => p.kind === kind);
        n = this.all.splice(old, 1)[0].n;
      } else {
        mesh.count++;
      }
      const a = k * 2.4 + Math.random();
      const off = many > 1 ? r * 0.95 * Math.sqrt(k + 0.35) : 0;
      const held = new THREE.Vector2(Math.cos(a) * off, Math.sin(a) * off);
      mesh.setColorAt(n, colour.set(0xffffff));
      this.all.push({
        kind,
        n,
        p: hand.clone().add(big.set(held.x, 0.05, held.y)),
        v: new THREE.Vector3(),
        turn: Math.random() * 6.28,
        roll: 0,
        rolls: 0,
        size: 0.9 + Math.random() * 0.25,
        held,
        still: false,
        up: 0,
        on: false,
      });
    }
    mesh.instanceColor!.needsUpdate = true;
  }

  /** The one on top there, off again. Whether there was one. */
  off(x: number, z: number): boolean {
    const under = (p: Piece, more: number): boolean =>
      p.still && Math.hypot(p.p.x - x, p.p.z - z) < KINDS[p.kind].r + more;
    const [one] = this.all
      .filter(p => under(p, 0.003))
      .sort((a, b) => b.up - a.up);
    if (!one) {
      return false;
    }
    this.all.splice(this.all.indexOf(one), 1);
    // The last of its kind has its place, so that there is no gap.
    const mesh = this.mesh(one.kind);
    const last = this.all.find(
      p => p.kind === one.kind && p.n === mesh.count - 1,
    );
    if (last) {
      last.n = one.n;
      mesh.setColorAt(last.n, colour.set(0xffffff));
      this.lay(last);
    }
    mesh.count--;
    // Whatever lay on it comes down.
    for (const p of this.all) {
      if (p.still && p.up > 0 && p.up >= one.up) {
        const reach = KINDS[p.kind].r + KINDS[one.kind].r;
        if (Math.hypot(p.p.x - one.p.x, p.p.z - one.p.z) < reach) {
          p.still = p.on = false;
          p.v.set(0, 0, 0);
          p.rolls = 0;
        }
      }
    }
    return true;
  }

  /** Put down just where they are held, and not thrown at all. */
  put(): void {
    for (const p of this.all) {
      if (p.held) {
        p.v.set(0, 0, 0);
        p.held = null;
      }
    }
  }

  /** Let go of, going so fast. */
  toss(vx: number, vz: number): void {
    const fast = Math.hypot(vx, vz);
    for (const p of this.all) {
      if (!p.held) {
        continue;
      }
      // They do not all go together, and less so the harder they are thrown.
      const loose = 0.05 + fast * 0.16;
      p.v.set(
        vx + (Math.random() - 0.5) * loose + p.held.x * 2.5,
        0.12 + fast * 0.3 + Math.random() * 0.12,
        vz + (Math.random() - 0.5) * loose + p.held.y * 2.5,
      );
      p.rolls = (Math.random() - 0.5) * (5 + fast * 22);
      p.held = null;
    }
  }

  step(dt: number, hand: THREE.Vector3): void {
    for (const p of this.all) {
      if (p.still) {
        continue;
      }
      if (p.held) {
        const soon = 1 - Math.exp(-24 * dt);
        p.p.x += (hand.x + p.held.x - p.p.x) * soon;
        p.p.y += (hand.y + 0.045 - p.p.y) * soon;
        p.p.z += (hand.z + p.held.y - p.p.z) * soon;
      } else {
        p.v.y -= BAKERY.gravity * dt;
        p.p.addScaledVector(p.v, dt);
        p.roll += p.rolls * dt;
        const {y, on} = this.floor(p.p.x, p.p.z);
        if (p.p.y < y + 0.03 && p.v.y < 0) {
          this.land(p, y, on);
        }
      }
      this.lay(p);
    }
    this.meshes.forEach(m => (m.instanceMatrix.needsUpdate = true));
  }

  private land(p: Piece, y: number, on: boolean): void {
    // On top of any that it has come down on. A little less than all of it, as
    // they are soft, and it is only leaning on them.
    const {r, tall} = KINDS[p.kind];
    let up = 0;
    for (const o of this.all) {
      const k = KINDS[o.kind];
      const off = Math.hypot(o.p.x - p.p.x, o.p.z - p.p.z);
      if (o.still && off < (r + k.r) * 0.72) {
        up = Math.max(up, o.up + Math.min(k.tall, tall + 0.002) * 0.9);
      }
    }
    if (p.p.y > y + up) {
      return;
    }
    p.p.y = y + up;
    if (!on && p.v.y < -0.5) {
      // It is hard there, and it goes skidding.
      p.v.set(p.v.x * 0.5, p.v.y * -0.25, p.v.z * 0.5);
      p.rolls *= 0.5;
      return;
    }
    p.still = true;
    p.roll = 0;
    p.up = up;
    p.on = on;
    this.landed();
  }

  private lay(p: Piece): void {
    q.setFromEuler(e.set(p.roll, p.turn, p.roll * 0.6, "YXZ"));
    lies.compose(p.p, q, big.setScalar(p.size));
    this.mesh(p.kind).setMatrixAt(p.n, lies);
  }

  /** What they are on has come up, or gone down, and they are so far done. */
  bake(done: number): void {
    const s = THREE.MathUtils.smoothstep;
    colour
      .set(0xffffff)
      .lerp(BROWN, 0.55 * s(done, 0.5, 1.4))
      .lerp(BLACK, s(done, 1.5, 2.3));
    for (const p of this.all) {
      if (p.on) {
        p.p.y = this.floor(p.p.x, p.p.z).y + p.up - 0.0006 * s(done, 0.3, 0.9);
        this.lay(p);
      }
      this.mesh(p.kind).setColorAt(p.n, colour);
    }
    this.meshes.forEach(m => {
      m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true;
    });
  }

  /** Whatever missed it is left behind. */
  sweep(): void {
    for (const p of this.all) {
      if (!p.on) {
        p.still = true;
        this.mesh(p.kind).setMatrixAt(p.n, lies.makeScale(0, 0, 0));
      }
    }
    this.meshes.forEach(m => (m.instanceMatrix.needsUpdate = true));
  }
}
