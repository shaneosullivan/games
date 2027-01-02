import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {dress} from "../render/lit";

// What the fair is made of: simple shapes, each in one colour, joined up into
// one for the whole of whatever moves together.

export type At = readonly [number, number, number];

const Y = new THREE.Vector3(0, 1, 0);
const spare = new THREE.Vector3();

export class Kit {
  private readonly parts: Array<THREE.BufferGeometry> = [];

  /** Any shape: turned about x, y and z, and then put somewhere. */
  add(
    shape: THREE.BufferGeometry,
    colour: THREE.ColorRepresentation,
    at: At = [0, 0, 0],
    turn: At = [0, 0, 0],
    size: At = [1, 1, 1],
  ): this {
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
      new THREE.Vector3(...size),
    );
    const part = shape.index ? shape.toNonIndexed() : shape.clone();
    part.applyMatrix4(matrix);
    part.deleteAttribute("uv");
    const {r, g, b} = new THREE.Color(colour);
    const count = part.getAttribute("position").count;
    const shades = new Float32Array(count * 3);
    for (let n = 0; n < count; n++) {
      shades.set([r, g, b], n * 3);
    }
    part.setAttribute("color", new THREE.BufferAttribute(shades, 3));
    this.parts.push(part);
    return this;
  }

  /** A box about its middle. */
  box(
    size: At,
    colour: THREE.ColorRepresentation,
    at: At,
    turn: At = [0, 0, 0],
  ): this {
    return this.add(new THREE.BoxGeometry(...size), colour, at, turn);
  }

  /** A drum standing on `at`, or a cone if the top of it is 0. */
  drum(
    top: number,
    foot: number,
    tall: number,
    colour: THREE.ColorRepresentation,
    [x, y, z]: At = [0, 0, 0],
    sides = 24,
  ): this {
    return this.add(
      new THREE.CylinderGeometry(top, foot, tall, sides),
      colour,
      [x, y + tall / 2, z],
    );
  }

  ball(
    r: number,
    colour: THREE.ColorRepresentation,
    at: At,
    size: At = [1, 1, 1],
    turn: At = [0, 0, 0],
  ): this {
    return this.add(
      new THREE.SphereGeometry(r, 14, 10),
      colour,
      at,
      turn,
      size,
    );
  }

  /** A pole from one place to another. */
  pole(
    from: At,
    to: At,
    r: number,
    colour: THREE.ColorRepresentation,
    sides = 8,
  ): this {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const long = a.distanceTo(b);
    const turn = new THREE.Euler().setFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(
        Y,
        spare.subVectors(b, a).normalize(),
      ),
    );
    const mid = a.add(b).multiplyScalar(0.5);
    return this.add(
      new THREE.CylinderGeometry(r, r, long, sides),
      colour,
      [mid.x, mid.y, mid.z],
      [turn.x, turn.y, turn.z],
    );
  }

  /** A hoop lying flat, or stood up across x. */
  hoop(
    r: number,
    thick: number,
    colour: THREE.ColorRepresentation,
    at: At,
    up = false,
    sides = 48,
  ): this {
    return this.add(
      new THREE.TorusGeometry(r, thick, 6, sides),
      colour,
      at,
      up ? [0, Math.PI / 2, 0] : [Math.PI / 2, 0, 0],
    );
  }

  /** A round tent of a roof, in stripes, with its edge at `at`. */
  tent(
    r: number,
    tall: number,
    colours: ReadonlyArray<THREE.ColorRepresentation>,
    [x, y, z]: At,
    sides = 24,
    hem = 0.5,
  ): this {
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const b = ((k + 1) / sides) * Math.PI * 2;
      const [ca, sa, cb, sb] = [
        Math.cos(a) * r,
        Math.sin(a) * r,
        Math.cos(b) * r,
        Math.sin(b) * r,
      ];
      const colour = colours[k % colours.length];
      this.add(
        faces([
          [sa, 0, ca],
          [sb, 0, cb],
          [0, tall, 0],
        ]),
        colour,
        [x, y, z],
      );
      // The same again from underneath, which is what is seen from a seat.
      this.add(
        faces([
          [sb, 0, cb],
          [sa, 0, ca],
          [0, tall, 0],
        ]),
        colour,
        [x, y - 0.03, z],
      );
      const low = -hem * 1.35;
      const [cm, sm] = [(ca + cb) / 2, (sa + sb) / 2];
      const flap: Array<At> = [
        [sa, 0, ca],
        [sa, -hem, ca],
        [sb, 0, cb],
        [sb, 0, cb],
        [sa, -hem, ca],
        [sb, -hem, cb],
        [sa, -hem, ca],
        [sm, low, cm],
        [sb, -hem, cb],
      ];
      const next = colours[(k + 1) % colours.length];
      this.add(faces(flap), next, [x, y, z]);
      this.add(faces([...flap].reverse()), next, [x, y, z]);
    }
    return this;
  }

  shape(): THREE.BufferGeometry {
    const shape = mergeGeometries(this.parts);
    this.parts.forEach(part => part.dispose());
    this.parts.length = 0;
    shape.computeBoundingSphere();
    return shape;
  }

  get empty(): boolean {
    return this.parts.length === 0;
  }

  mesh(material: THREE.Material = gloss): THREE.Mesh {
    const mesh = new THREE.Mesh(this.shape(), material);
    mesh.castShadow = mesh.receiveShadow = material === gloss;
    return mesh;
  }

  /** So many of them, that each go their own way: see `Many`. */
  many(count: number, room: number, tall: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(this.shape(), gloss, count);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Anywhere that any of them goes, as they are never all in one place.
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, tall, 0), room);
    return mesh;
  }
}

/** Loose triangles, three corners each. */
export function faces(corners: ReadonlyArray<At>): THREE.BufferGeometry {
  const shape = new THREE.BufferGeometry();
  shape.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(corners.flat()), 3),
  );
  shape.computeVertexNormals();
  return shape;
}

/** Painted wood and steel. */
export const gloss = dress(
  new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.5,
    metalness: 0,
  }),
);

/** How bright each set of bulbs is just now: see Fair. */
export const bright = [{value: 1}, {value: 1}];

/** Two sets of bulbs, which go on and off by turns. */
export const glows = bright.map(now =>
  dress(new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.4}), {
    uniforms: {bright: now},
    fragmentPars: "uniform float bright;",
    glow: "totalEmissiveRadiance += vColor.rgb * bright;",
  }),
);

/** Bulbs, every second one in the other set. */
export class Bulbs {
  private readonly kits = [new Kit(), new Kit()];
  private count = 0;

  one(
    at: At,
    colour: THREE.ColorRepresentation,
    r = 0.1,
    set = this.count % 2,
  ): this {
    this.count++;
    this.kits[set].add(new THREE.OctahedronGeometry(r, 1), colour, at);
    return this;
  }

  /** Round a hoop like `Kit.hoop`. */
  round(
    r: number,
    many: number,
    colours: ReadonlyArray<THREE.ColorRepresentation>,
    [x, y, z]: At,
    up = false,
    size = 0.1,
  ): this {
    for (let k = 0; k < many; k++) {
      const a = (k / many) * Math.PI * 2;
      const [c, s] = [Math.cos(a) * r, Math.sin(a) * r];
      this.one(
        up ? [x, y + c, z + s] : [x + c, y, z + s],
        colours[k % colours.length],
        size,
      );
    }
    return this;
  }

  /** Along a string that sags. */
  string(
    from: At,
    to: At,
    many: number,
    sag: number,
    colours: ReadonlyArray<THREE.ColorRepresentation>,
  ): this {
    for (let k = 0; k <= many; k++) {
      const t = k / many;
      this.one(
        [
          from[0] + (to[0] - from[0]) * t,
          from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t),
          from[2] + (to[2] - from[2]) * t,
        ],
        colours[k % colours.length],
      );
    }
    return this;
  }

  addTo(group: THREE.Object3D): void {
    this.kits.forEach((kit, k) => {
      if (!kit.empty) {
        group.add(kit.mesh(glows[k]));
      }
    });
  }
}

/** Words painted on a board, `wide` metres of it, facing +z. */
export function board(
  words: string,
  wide: number,
  tall: number,
  ground: string,
  ink: string,
): THREE.Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = Math.round((1024 * tall) / wide);
  const c = canvas.getContext("2d")!;
  const {width, height} = canvas;
  c.fillStyle = ground;
  c.fillRect(0, 0, width, height);
  c.strokeStyle = ink;
  c.lineWidth = height * 0.05;
  c.strokeRect(
    height * 0.07,
    height * 0.07,
    width - height * 0.14,
    height * 0.86,
  );
  let size = height * 0.62;
  c.textAlign = "center";
  c.textBaseline = "middle";
  const font = (): string => `900 ${size}px Georgia, "Times New Roman", serif`;
  c.font = font();
  size *= Math.min(1, (width * 0.86) / c.measureText(words).width);
  c.font = font();
  c.lineJoin = "round";
  c.lineWidth = size * 0.16;
  c.strokeStyle = "rgba(40,10,20,0.85)";
  c.strokeText(words, width / 2, height * 0.54);
  c.fillStyle = ink;
  c.fillText(words, width / 2, height * 0.54);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const material = dress(
    new THREE.MeshStandardMaterial({map, roughness: 0.6}),
    {
      uniforms: {bright: bright[0]},
      fragmentPars: "uniform float bright;",
      // Lit from in front at night, and steadily.
      glow: "totalEmissiveRadiance += diffuseColor.rgb * min(bright, 0.8);",
    },
  );
  return new THREE.Mesh(new THREE.PlaneGeometry(wide, tall), material);
}

/** Somebody sat at the wheel of something, with their hips at 0. */
export function sitter(
  kit: Kit,
  shirt: THREE.ColorRepresentation,
  hair: THREE.ColorRepresentation,
  skin: THREE.ColorRepresentation,
  [x, y, z]: At,
  /** What they wear goes in this, if it is to be of many colours. */
  worn = kit,
): void {
  const at = (dx: number, dy: number, dz: number): At => [
    x + dx,
    y + dy,
    z + dz,
  ];
  worn.ball(0.17, shirt, at(0, 0.3, 0), [1.05, 1.75, 0.75]);
  kit.ball(0.135, skin, at(0, 0.76, 0), [0.95, 1.1, 1]);
  kit.ball(0.145, hair, at(0, 0.81, 0.03), [1, 0.95, 1]);
  for (const s of [-1, 1]) {
    worn.pole(at(s * 0.2, 0.48, 0), at(s * 0.17, 0.27, -0.34), 0.05, shirt, 6);
    kit.ball(0.055, skin, at(s * 0.16, 0.27, -0.38));
    kit.pole(
      at(s * 0.1, 0.07, 0),
      at(s * 0.11, 0.1, -0.42),
      0.085,
      0x2f4468,
      6,
    );
  }
}
