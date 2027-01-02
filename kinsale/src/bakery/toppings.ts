import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {BAKERY} from "../config";
import {cooks} from "./food";

// What goes on top: icing that runs down the sides, icing that is piped on with
// the bag, and things that are dropped on one at a time.

export const ICES: Record<string, number> = {
  lemon: 0xfbe98a,
  pink: 0xf7a8c4,
  chocolate: 0x5a2d18,
  custard: 0xfbd75a,
  cream: 0xfffaf0,
  jam: 0xb3162c,
};

/** Runs out over the top of something in a tin, and down the sides in drips:
 *  for the same shape as that, a little bigger. */
export function runny(colour: number): {
  material: THREE.MeshPhysicalMaterial;
  spread: THREE.IUniform<number>;
} {
  const spread = {value: 0};
  const {material} = cooks(
    /* glsl */ `
    if (vFood.y < 1.5) {
      float out1 = length(vFood - 0.5) * 2.0 + 0.16 * fMany(vFood * 9.0);
      if (out1 > spread * 3.4) discard;
    } else {
      float x = vFood.x * 23.0, f = fract(x) - 0.5;
      float ran = smoothstep(0.35, 1.0, spread);
      float drip = sqrt(max(0.0, 1.0 - f * f * 5.5));
      float low = (0.1 + (0.12 + 0.62 * fHash(vec2(floor(x), 3.0))) * drip) * ran;
      if (vFood.y - 2.0 > low) discard;
    }`,
    {spread},
    {color: colour, roughness: 0.28, clearcoat: 0.5, clearcoatRoughness: 0.3},
  );
  return {material, spread};
}

const lies = new THREE.Matrix4();
const box = new THREE.Box3();
const spot = new THREE.Vector3();
const turn = new THREE.Quaternion();
const big = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Icing out of the bag, in dabs, close enough together to be a rope. */
export class Piped {
  readonly mesh: THREE.InstancedMesh;
  many = 0;
  private readonly last = new THREE.Vector3();
  private lastTurn = 0;
  private size = 0;

  constructor(
    private readonly kind: {
      apart: number;
      least: number;
      most: number;
      grows: number;
      /** How tall it is for how wide, and how deep the folds in it are. */
      tall: number;
      folds: number;
    },
    private readonly most = 900,
  ) {
    const rows: Array<THREE.Vector2> = [];
    for (let k = 0; k <= 9; k++) {
      const s = k / 9;
      rows.push(
        new THREE.Vector2(
          Math.max(1e-3, (1 - s ** 1.7) ** 0.75),
          s * kind.tall,
        ),
      );
    }
    const shape = new THREE.LatheGeometry(rows, 35);
    const at = shape.getAttribute("position");
    for (let k = 0; k < at.count; k++) {
      // As the teeth of the nozzle made it, and with a twist.
      const [x, y, z] = [at.getX(k), at.getY(k), at.getZ(k)];
      const by = 1 + kind.folds * Math.cos(Math.atan2(z, x) * 7 + y * 1.6);
      at.setX(k, x * by);
      at.setZ(k, z * by);
    }
    shape.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(
      shape,
      new THREE.MeshPhysicalMaterial({
        roughness: 0.42,
        clearcoat: 0.25,
        side: THREE.DoubleSide,
      }),
      this.most,
    );
    this.mesh.count = 0;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  /** Off again, within `r` of there. Whether there was any. */
  wipe(x: number, z: number, r: number): boolean {
    let any = false;
    for (let k = 0; k < this.many; k++) {
      this.mesh.getMatrixAt(k, lies);
      const [px, pz] = [lies.elements[12], lies.elements[14]];
      if (lies.elements[0] || lies.elements[2]) {
        if (Math.hypot(px - x, pz - z) < r) {
          this.mesh.setMatrixAt(k, lies.makeScale(0, 0, 0));
          any = true;
        }
      }
    }
    this.mesh.instanceMatrix.needsUpdate ||= any;
    return any;
  }

  /** All of it has been taken off. */
  get none(): boolean {
    for (let k = 0; k < this.many; k++) {
      this.mesh.getMatrixAt(k, lies);
      if (lies.elements[0] || lies.elements[2]) {
        return false;
      }
    }
    return true;
  }

  /** Lifted: what comes next is not joined on to this. */
  stop(): void {
    this.size = 0;
  }

  /** So long of it, out at a place: a longer one if that is where it was, and
   *  otherwise on along the way. Whether any came. */
  squeeze(
    x: number,
    y: number,
    z: number,
    dt: number,
    colour: number,
  ): boolean {
    const P = this.kind;
    const {last, mesh} = this;
    const off = Math.hypot(x - last.x, z - last.z);
    if (this.size > 0 && off < P.apart) {
      if (this.size >= P.most) {
        return false;
      }
      // Bigger and bigger for as long as it is held there.
      this.size += P.grows * dt;
      this.lay(this.many - 1);
      return true;
    }
    const steps = this.size > 0 ? Math.min(12, Math.ceil(off / P.apart)) : 1;
    const was = last.clone();
    for (let k = 1; k <= steps && this.many < this.most; k++) {
      const s = k / steps;
      last.set(
        was.x + (x - was.x) * (steps > 1 ? s : 1),
        y,
        was.z + (z - was.z) * (steps > 1 ? s : 1),
      );
      this.size = P.least;
      this.lastTurn += 0.5;
      this.many++;
      mesh.count = this.many;
      mesh.setColorAt(this.many - 1, new THREE.Color(colour));
      this.lay(this.many - 1);
    }
    mesh.instanceColor!.needsUpdate = true;
    return true;
  }

  private lay(k: number): void {
    const {size, mesh} = this;
    const tall = size * (1 + 14 * Math.max(0, size - 0.009));
    mesh.setMatrixAt(
      k,
      lies.compose(
        this.last,
        turn.setFromAxisAngle(UP, this.lastTurn),
        big.set(size, tall, size),
      ),
    );
    mesh.instanceMatrix.needsUpdate = true;
  }
}

interface Falling {
  one: THREE.Object3D;
  to: number;
  v: number;
  r: number;
}

/** Things that were let go of: they fall, and bounce a bit where they land, and
 *  nudge over whatever they come down on. */
export class Dropped {
  readonly group = new THREE.Group();
  private readonly all: Array<Falling> = [];
  /** Taken off again, and on their way out of sight. */
  private readonly off: Array<{one: THREE.Object3D; left: number}> = [];

  constructor(
    private readonly lies: (x: number, z: number) => number,
    private readonly landed: () => void,
    /** How much higher is the edge of something, and not just a slope. */
    private readonly ledge = Infinity,
  ) {}

  get many(): number {
    return this.all.length;
  }

  /** From wherever it is now. `r` is how much room it takes up. */
  drop(one: THREE.Object3D, r: number): void {
    this.group.add(one);
    const {x, z} = one.position;
    this.all.push({one, to: this.lies(x, z), v: -0.01, r});
  }

  /** The nearest one that a finger is on, off again. */
  take(ray: THREE.Ray): THREE.Object3D | null {
    let best: Falling | null = null;
    let near = Infinity;
    for (const f of this.all) {
      // A little more than it is, as some are as small as peas.
      box.setFromObject(f.one).expandByScalar(0.003);
      const at = ray.intersectBox(box, spot);
      const off = at ? at.distanceTo(ray.origin) : Infinity;
      if (off < near) {
        [best, near] = [f, off];
      }
    }
    if (!best) {
      return null;
    }
    this.all.splice(this.all.indexOf(best), 1);
    this.off.push({one: best.one, left: 0.22});
    return best.one;
  }

  has(name: string): boolean {
    return this.all.some(f => f.one.name === name);
  }

  /** What they lie on is not as high as it was. */
  settle(): void {
    for (const f of this.all) {
      const {x, y, z} = f.one.position;
      f.to = this.lies(x, z);
      if (f.v === 0 && y > f.to + 0.001) {
        f.v = -0.01;
      }
    }
  }

  /** The middle of it is past the edge of what it came down on, and the rest is
   *  not: how high that is, and which way is off it. */
  private leans({
    one,
    r,
  }: Falling): {high: number; x: number; z: number} | null {
    const {x, z} = one.position;
    const here = this.lies(x, z);
    // Off all of it, or only on what sticks out from under the rest.
    const over = here < 0.0125 ? 0.0125 : here + this.ledge;
    let high = 0;
    const way = {x: 0, z: 0};
    for (let k = 0; k < 12; k++) {
      const t = (k / 12) * Math.PI * 2;
      const [dx, dz] = [Math.cos(t), Math.sin(t)];
      const on = this.lies(x + dx * r, z + dz * r);
      if (on > over) {
        high = Math.max(high, on);
        way.x -= dx;
        way.z -= dz;
      }
    }
    const far = Math.hypot(way.x, way.z);
    return high ? {high, x: way.x / (far || 1), z: way.z / (far || 1)} : null;
  }

  step(dt: number): void {
    for (const o of this.off) {
      o.left -= dt;
      o.one.position.y += dt * 0.3;
      o.one.scale.setScalar(Math.max(0.001, o.left / 0.22));
      if (o.left <= 0) {
        this.group.remove(o.one);
        o.one.traverse(m => {
          if (m instanceof THREE.Mesh) {
            m.geometry.dispose();
          }
        });
      }
    }
    while (this.off.length && this.off[0].left <= 0) {
      this.off.shift();
    }
    for (const f of this.all) {
      const at = f.one.position;
      if (f.v === 0) {
        continue;
      }
      // It slides off the edge, and does not go down through it.
      const leans = this.leans(f);
      f.to = leans ? leans.high : this.lies(at.x, at.z);
      if (leans && at.y < leans.high + 0.002) {
        at.x += leans.x * BAKERY.tops.slides * dt;
        at.z += leans.z * BAKERY.tops.slides * dt;
      }
      f.v -= BAKERY.gravity * dt;
      at.y += f.v * dt;
      if (at.y > f.to) {
        continue;
      }
      if (f.v < -0.5) {
        this.landed();
        this.part(f);
      }
      at.y = f.to;
      f.v = f.v < -0.35 ? f.v * -0.25 : leans ? -0.01 : 0;
    }
  }

  private part(f: Falling): void {
    for (let k = 0; k < 4; k++) {
      for (const g of this.all) {
        const [a, b] = [f.one.position, g.one.position];
        const [dx, dz] = [b.x - a.x, b.z - a.z];
        const off = Math.hypot(dx, dz);
        const reach = (f.r + g.r) * 0.92;
        if (g === f || off >= reach) {
          continue;
        }
        // The other makes room, as this one is where it was asked to be.
        const by = (reach - off) / Math.max(off, 1e-4);
        b.x += off < 1e-4 ? reach : dx * by;
        b.z += dz * by;
        g.to = this.lies(b.x, b.z);
        if (g.v === 0) {
          // It may have been pushed off the edge of something.
          g.v = b.y > g.to + 0.002 || this.leans(g) ? -0.01 : 0;
          b.y = Math.max(b.y, g.to);
        }
      }
    }
  }
}

/** One that stands on its wide end. */
export function strawberry(): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.LatheGeometry(
    [
      [0.0001, 0],
      [0.008, 0.0005],
      [0.0115, 0.005],
      [0.0105, 0.012],
      [0.006, 0.02],
      [0.0001, 0.0245],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    26,
  );
  const red = cooks(
    /* glsl */ `
    vec2 p = vFood * vec2(13.0, 7.0);
    p.x += 0.5 * mod(floor(p.y), 2.0);
    vec2 f = (fract(p) - 0.5) * vec2(1.0, 0.8);
    c = mix(c, vec3(0.98, 0.8, 0.36), 1.0 - smoothstep(0.09, 0.15, length(f)));`,
    {},
    {color: 0xd6201f, roughness: 0.3, clearcoat: 0.5},
  ).material;
  const berry = new THREE.Mesh(shape, red);
  berry.castShadow = true;
  const leaf = new THREE.Mesh(
    new THREE.CircleGeometry(0.0135, 15).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0x4f9a3a,
      roughness: 0.7,
      side: THREE.DoubleSide,
    }),
  );
  const at = leaf.geometry.getAttribute("position");
  for (let k = 1; k < at.count; k++) {
    // A star of five or so.
    const by = k % 3 === 1 ? 1 : 0.5;
    at.setXYZ(k, at.getX(k) * by, k % 3 === 1 ? 0.002 : 0, at.getZ(k) * by);
  }
  leaf.geometry.computeVertexNormals();
  leaf.position.y = 0.0006;
  g.add(berry, leaf);
  return g;
}

/** A round of banana, lying flat. */
export function slice(r = 0.0155, tall = 0.005): THREE.Group {
  const g = new THREE.Group();
  const side = new THREE.Mesh(
    new THREE.CylinderGeometry(r, r, tall, 30, 1, true),
    new THREE.MeshStandardMaterial({color: 0xf6e6ae, roughness: 0.6}),
  );
  const top = new THREE.Mesh(
    new THREE.CircleGeometry(r, 30).rotateX(-Math.PI / 2),
    cooks(
      /* glsl */ `
      vec2 q = vFood - 0.5;
      float r1 = length(q) * 2.0, t = atan(q.y, q.x);
      c = mix(vec3(0.95, 0.84, 0.5), vec3(0.98, 0.92, 0.68), smoothstep(0.2, 0.5, r1));
      float three = abs(fract(t / 6.2832 * 3.0) - 0.5) * 2.0;
      float seed = (1.0 - smoothstep(0.0, 0.34, three)) * step(0.14, r1) * step(r1, 0.4)
        * step(0.45, fHash(floor(q * 46.0)));
      c = mix(c, vec3(0.3, 0.2, 0.1), seed * 0.85);
      c = mix(c, vec3(0.9, 0.76, 0.38), smoothstep(0.88, 1.0, r1));`,
      {},
      {roughness: 0.5},
    ).material,
  );
  top.position.y = tall / 2;
  side.castShadow = top.castShadow = true;
  const both = new THREE.Group();
  both.add(side, top);
  both.position.y = tall / 2;
  g.add(both);
  return g;
}

export interface Candle {
  group: THREE.Group;
  flame: THREE.Mesh;
  lit: boolean;
}

export function candle(colour: number): Candle {
  const group = new THREE.Group();
  const wax = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0026, 0.0026, 0.042, 14),
    cooks(
      /* glsl */ `
      c = mix(c, vec3(1.0, 0.98, 0.94), step(0.5, fract(vFood.y * 4.0 + vFood.x)));`,
      {},
      {color: colour, roughness: 0.4},
    ).material,
  );
  wax.position.y = 0.016;
  wax.castShadow = true;
  const wick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0005, 0.0005, 0.005, 6),
    new THREE.MeshStandardMaterial({color: 0x2a2320}),
  );
  wick.position.y = 0.039;
  const flame = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        [0.0001, 0],
        [0.0024, 0.003],
        [0.0021, 0.0065],
        [0.0001, 0.0145],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      12,
    ),
    new THREE.MeshBasicMaterial({color: new THREE.Color(3.2, 1.7, 0.45)}),
  );
  flame.position.y = 0.0395;
  group.add(wax, wick, flame);
  return {group, flame, lit: true};
}

/** Lots of little round ones, in rings, and hollow where it came off. */
export function raspberry(): THREE.Group {
  const g = new THREE.Group();
  const parts: Array<THREE.BufferGeometry> = [];
  [
    [0.0066, 0.003, 9],
    [0.0072, 0.0068, 9],
    [0.0058, 0.0104, 8],
    [0.0032, 0.0132, 5],
    [0, 0.0144, 1],
  ].forEach(([r, y, n], row) => {
    for (let k = 0; k < n; k++) {
      const a = ((k + row * 0.5) / n) * Math.PI * 2;
      parts.push(
        new THREE.IcosahedronGeometry(0.0027, 2).translate(
          Math.cos(a) * r,
          y,
          Math.sin(a) * r,
        ),
      );
    }
  });
  const mesh = new THREE.Mesh(
    mergeGeometries(parts),
    new THREE.MeshPhysicalMaterial({
      color: 0xc4164a,
      roughness: 0.35,
      clearcoat: 0.3,
    }),
  );
  mesh.castShadow = true;
  g.add(mesh);
  return g;
}

export function blueberry(): THREE.Group {
  const g = new THREE.Group();
  const blue = new THREE.MeshStandardMaterial({
    color: 0x36437f,
    roughness: 0.55,
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.0078, 20, 14), blue);
  ball.scale.y = 0.9;
  ball.position.y = 0.007;
  const crown = new THREE.Mesh(
    new THREE.TorusGeometry(0.0023, 0.0008, 6, 10).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({color: 0x232b56, roughness: 0.8}),
  );
  crown.position.y = 0.014;
  ball.castShadow = true;
  g.add(ball, crown);
  g.rotation.set(0.5, 0, 0.3);
  return g;
}

/** A scoop of it, a little melted round the bottom. */
export function iceCream(): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.SphereGeometry(0.019, 40, 26);
  const at = shape.getAttribute("position");
  const p = new THREE.Vector3();
  for (let k = 0; k < at.count; k++) {
    p.fromBufferAttribute(at, k);
    const low = Math.max(0, -p.y / 0.019);
    const a = Math.atan2(p.z, p.x);
    // Ragged where the scoop let go of it, and rough all over.
    const wide = 1 + 0.34 * low * (1 + 0.28 * Math.sin(a * 5 + 1));
    const rough =
      1 + 0.02 * Math.sin(p.x * 900) * Math.sin(p.z * 800 + p.y * 700);
    at.setXYZ(
      k,
      p.x * wide * rough,
      Math.max(p.y * rough, -0.011) + 0.011,
      p.z * wide * rough,
    );
  }
  shape.computeVertexNormals();
  const ball = new THREE.Mesh(
    shape,
    new THREE.MeshStandardMaterial({color: 0xfff1cf, roughness: 0.5}),
  );
  ball.castShadow = ball.receiveShadow = true;
  g.add(ball);
  return g;
}

/** Whipped, and put down in a swirl. */
export function cream(): THREE.Group {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({
    color: 0xfffaf0,
    roughness: 0.45,
  });
  [
    [0.0125, 0.0055, 0.0045],
    [0.0085, 0.005, 0.0115],
    [0.0042, 0.0045, 0.0175],
  ].forEach(([r, thick, y]) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(r, thick, 14, 30).rotateX(Math.PI / 2),
      white,
    );
    ring.position.set((Math.random() - 0.5) * 0.0015, y, 0);
    g.add(ring);
  });
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.005, 0.011, 16), white);
  tip.position.y = 0.0245;
  tip.rotation.z = 0.25;
  g.add(tip);
  g.traverse(one => (one.castShadow = one.receiveShadow = true));
  return g;
}
