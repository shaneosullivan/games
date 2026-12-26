import * as THREE from "three";
import {GLTFExporter} from "three/examples/jsm/exporters/GLTFExporter.js";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {BAKE} from "../config";
import {FRAGMENT, furLook, type FurLook, GROW, PAINT, VERTEX} from "../dog/fur";
import {HANG, ROPE_PAINT, ROPE_VERTEX, ropesFrom} from "../dog/ropes";
import {type About, hairIn, NAMES} from "./pack";

/**
 * A shared dog with its fur on, for any app that can open a model.
 *
 * What is shared has only the skin in it, and numbers for the hair, and our own
 * page grows it. Anything else would show a bald dog. So here the hair is grown
 * once and kept: the skin is copied a few times, each a little further out, just
 * as `fur.ts` draws it, and what the shaders paint is caught in one picture that
 * they all wear. How far out each hair goes is in the see-through part of the
 * picture, so a layer is only told how long a hair must be to be seen in it.
 *
 * The shaders themselves do the work, so it cannot come to differ from the dog
 * on the screen. It goes by the shared file, so it works for old ones too.
 */

/** Has the graphics chip work something out for every corner of a shape, and
 *  reads the answers. */
function ask(
  renderer: THREE.WebGLRenderer,
  geo: THREE.BufferGeometry,
  copies: number,
  uniforms: Record<string, {value: unknown}>,
  vertex: string,
  body: string,
): Float32Array {
  const each = geo.attributes.position.count;
  const total = each * copies;
  const w = 1024;
  const h = Math.ceil(total / w);
  // Some old iPads can only draw in half the detail, which is still plenty.
  const whole = renderer.extensions.has("EXT_color_buffer_float");
  const target = new THREE.WebGLRenderTarget(w, h, {
    type: whole ? THREE.FloatType : THREE.HalfFloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: false,
  });
  const bare = geo.clone();
  bare.index = null;
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexColors: !!geo.attributes.color,
    vertexShader: `${vertex}
      varying vec4 vAnswer;
      void main() {
        ${body}
        int asked = gl_InstanceID * ${each} + gl_VertexID;
        vec2 dot = vec2(asked % ${w}, asked / ${w}) + 0.5;
        gl_Position = vec4(dot / vec2(${w}, ${h}) * 2.0 - 1.0, 0.0, 1.0);
        gl_PointSize = 1.0;
      }`,
    fragmentShader: `precision highp float;
      varying vec4 vAnswer;
      void main() {
        gl_FragColor = vAnswer;
      }`,
    blending: THREE.NoBlending,
    depthTest: false,
  });
  const points = new THREE.Points(bare, mat);
  points.frustumCulled = false;
  draw(renderer, points, target);
  const size = w * h * 4;
  let out: Float32Array;
  if (whole) {
    out = new Float32Array(size);
    renderer.readRenderTargetPixels(target, 0, 0, w, h, out);
  } else {
    const half = new Uint16Array(size);
    renderer.readRenderTargetPixels(target, 0, 0, w, h, half);
    out = Float32Array.from(half, THREE.DataUtils.fromHalfFloat);
  }
  target.dispose();
  mat.dispose();
  bare.dispose();
  return out;
}

const nowhere = new THREE.Camera();

function draw(
  renderer: THREE.WebGLRenderer,
  thing: THREE.Object3D,
  target: THREE.WebGLRenderTarget,
  clear = true,
): void {
  const was = {target: renderer.getRenderTarget(), auto: renderer.autoClear};
  const colour = renderer.getClearColor(new THREE.Color());
  const alpha = renderer.getClearAlpha();
  const scene = new THREE.Scene();
  scene.add(thing);
  renderer.autoClear = clear;
  renderer.setClearColor(0, 0);
  renderer.setRenderTarget(target);
  renderer.render(scene, nowhere);
  renderer.setRenderTarget(was.target);
  renderer.setClearColor(colour, alpha);
  renderer.autoClear = was.auto;
}

/** Numbers three at a time out of answers four at a time. */
function threes(
  from: Float32Array,
  n: number,
  at: (i: number) => number = i => i,
): Float32Array {
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const o = at(i) * 4;
    out[i * 3] = from[o];
    out[i * 3 + 1] = from[o + 1];
    out[i * 3 + 2] = from[o + 2];
  }
  return out;
}

/** A skin cut into pieces that lie flat, all in one square. */
interface Flat {
  /** Which corner of the skin each corner is: those along a cut are there
   *  twice. */
  from: Array<number>;
  index: Array<number>;
  uv: Float32Array;
}

/**
 * Cuts it up. A piece grows from one triangle to the next for as long as they
 * face much the same way, and is then looked at from straight in front. It stops
 * where it would come to lie over itself.
 */
function flatten(at: Float32Array, index: ArrayLike<number>): Flat {
  const count = index.length / 3;
  const V = THREE.Vector3;
  const [a, b, c] = [new V(), new V(), new V()];
  const facing = new Float32Array(index.length);
  const middle = new Float32Array(index.length);
  let edge = 0;
  const beside = new Map<number, Array<number>>();
  const corners = at.length / 3;
  for (let t = 0; t < count; t++) {
    a.fromArray(at, index[t * 3] * 3);
    b.fromArray(at, index[t * 3 + 1] * 3);
    c.fromArray(at, index[t * 3 + 2] * 3);
    edge += a.distanceTo(b) / count;
    middle[t * 3] = (a.x + b.x + c.x) / 3;
    middle[t * 3 + 1] = (a.y + b.y + c.y) / 3;
    middle[t * 3 + 2] = (a.z + b.z + c.z) / 3;
    b.sub(a);
    c.sub(a);
    b.cross(c)
      .normalize()
      .toArray(facing, t * 3);
    for (let q = 0; q < 3; q++) {
      const i = index[t * 3 + q];
      const j = index[t * 3 + ((q + 1) % 3)];
      const key = Math.min(i, j) * corners + Math.max(i, j);
      const list = beside.get(key);
      if (list) {
        list.push(t);
      } else {
        beside.set(key, [t]);
      }
    }
  }
  const from: Array<number> = [];
  const out: Array<number> = [];
  const flat: Array<number> = [];
  const pieces: Array<{x: number; y: number; w: number; h: number}> = [];
  const whose: Array<number> = [];
  const done = new Uint8Array(count);
  for (let seed = 0; seed < count; seed++) {
    if (done[seed]) {
      continue;
    }
    // Which way this piece is looked at from: along x, y or z.
    let axis = 0;
    for (let q = 1; q < 3; q++) {
      if (Math.abs(facing[seed * 3 + q]) > Math.abs(facing[seed * 3 + axis])) {
        axis = q;
      }
    }
    const sign = Math.sign(facing[seed * 3 + axis]) || 1;
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    const taken = new Map<number, number>();
    const mine = new Map<number, number>();
    const queue = [seed];
    done[seed] = 1;
    const box = {x: Infinity, y: Infinity, w: -Infinity, h: -Infinity};
    for (let n = 0; n < queue.length; n++) {
      const t = queue[n];
      for (let q = 0; q < 3; q++) {
        const i = index[t * 3 + q];
        let to = mine.get(i);
        if (to === undefined) {
          to = from.length;
          mine.set(i, to);
          from.push(i);
          whose.push(pieces.length);
          const [x, y] = [at[i * 3 + u] * sign, at[i * 3 + v]];
          flat.push(x, y);
          box.x = Math.min(box.x, x);
          box.y = Math.min(box.y, y);
          box.w = Math.max(box.w, x);
          box.h = Math.max(box.h, y);
        }
        out.push(to);
      }
      for (let q = 0; q < 3; q++) {
        const i = index[t * 3 + q];
        const j = index[t * 3 + ((q + 1) % 3)];
        for (const next of beside.get(
          Math.min(i, j) * corners + Math.max(i, j),
        )!) {
          if (done[next] || facing[next * 3 + axis] * sign < BAKE.slant) {
            continue;
          }
          const key =
            Math.round(middle[next * 3 + u] / edge) * 65536 +
            Math.round(middle[next * 3 + v] / edge);
          const deep = middle[next * 3 + axis];
          const under = taken.get(key);
          if (under !== undefined && Math.abs(under - deep) > edge * 2.5) {
            continue;
          }
          taken.set(key, deep);
          done[next] = 1;
          queue.push(next);
        }
      }
    }
    box.w -= box.x;
    box.h -= box.y;
    pieces.push(box);
  }

  // Put away in rows, tallest first, as big as they can be and all fit.
  const order = pieces.map((_, i) => i);
  order.sort((i, j) => pieces[j].h - pieces[i].h);
  const spot = pieces.map(() => [0, 0]);
  const gap = BAKE.apart / BAKE.picture;
  const fits = (scale: number): boolean => {
    let [x, y, row] = [gap, gap, 0];
    for (const i of order) {
      const w = pieces[i].w * scale + gap;
      const h = pieces[i].h * scale + gap;
      if (x + w > 1) {
        x = gap;
        y += row;
        row = 0;
      }
      if (x + w > 1 || y + h > 1) {
        return false;
      }
      spot[i] = [x, y];
      x += w;
      row = Math.max(row, h);
    }
    return true;
  };
  let scale = 4;
  while (!fits(scale)) {
    scale *= 0.98;
  }
  const uv = Float32Array.from(flat, (value, i) => {
    const piece = whose[i >> 1];
    const {x, y} = pieces[piece];
    return (value - (i & 1 ? y : x)) * scale + spot[piece][i & 1];
  });
  return {from, index: out, uv};
}

/** Everything about the skin at only some of its corners, or some twice. */
function pick(
  from: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  which: ReadonlyArray<number>,
  whole = false,
): THREE.BufferAttribute {
  const size = from.itemSize;
  const to = new (whole ? Uint16Array : Float32Array)(which.length * size);
  which.forEach((n, i) => {
    for (let q = 0; q < size; q++) {
      to[i * size + q] = from.getComponent(n, q);
    }
  });
  return new THREE.BufferAttribute(to, size);
}

/** Light, written down the way a picture has it. */
const WRITTEN = /* glsl */ `
  vec3 written(vec3 c) {
    c = clamp(c, 0.0, 1.0);
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  }`;

/** What has been drawn, as dots. */
function dotsOf(
  renderer: THREE.WebGLRenderer,
  target: THREE.WebGLRenderTarget,
): Uint8ClampedArray<ArrayBuffer> {
  const {width: w, height: h} = target;
  const dots = new Uint8ClampedArray(w * h * 4);
  const bytes = new Uint8Array(dots.buffer);
  renderer.readRenderTargetPixels(target, 0, 0, w, h, bytes);
  target.dispose();
  return dots;
}

function pictureOf(
  dots: Uint8ClampedArray<ArrayBuffer>,
  w: number,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  const all = new ImageData(dots, w);
  canvas.width = w;
  canvas.height = all.height;
  canvas.getContext("2d", {willReadFrequently: true})!.putImageData(all, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = false;
  return map;
}

/** The coat, as it is painted, laid out flat. */
function picture(
  renderer: THREE.WebGLRenderer,
  geo: THREE.BufferGeometry,
  look: FurLook,
): THREE.CanvasTexture {
  const n = BAKE.picture;
  const target = new THREE.WebGLRenderTarget(n, n, {depthBuffer: false});
  const nudge = {value: new THREE.Vector2()};
  const mat = new THREE.ShaderMaterial({
    uniforms: {...look, nudge, shell: {value: 0.6}},
    vertexColors: true,
    vertexShader: `uniform float shell;
      uniform vec2 nudge;
      varying vec3 vDye;
      ${VERTEX}
      void main() {
        ${GROW}
        vDye = color;
        gl_Position = vec4((uv + nudge) * 2.0 - 1.0, 0.0, 1.0);
      }`,
    fragmentShader: `precision highp float;
      varying vec3 vDye;
      ${FRAGMENT}
      ${WRITTEN}
      void main() {
        vec4 diffuseColor = vec4(vDye, 1.0);
        ${PAINT(false)}
        // How far out it can still be seen: the sums for "cover" in fur.ts,
        // turned round. It is what each layer is compared with.
        float froth = texture(uNoise, vRoot * 5.0).g * 0.6 + texture(uNoise, vRoot * 9.0).b * 0.4;
        float far = clamp(mix((hairs - 0.06) / 0.84, (froth - 0.025) / 0.72, soap), 0.0, 1.0);
        gl_FragColor = vec4(written(diffuseColor.rgb), mix(${BAKE.faint.toFixed(2)}, 1.0, far));
      }`,
    blending: THREE.NoBlending,
    depthTest: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  // A bit to each side first, so that the edges are not frayed.
  let first = true;
  for (const far of [BAKE.apart / 2, BAKE.apart / 4, 0]) {
    for (let i = 0; i < (far ? 8 : 1); i++) {
      const a = (i * Math.PI) / 4;
      nudge.value.set(Math.cos(a), Math.sin(a)).multiplyScalar(far / n);
      draw(renderer, mesh, target, first);
      first = false;
    }
  }
  const dots = dotsOf(renderer, target);
  mat.dispose();
  // What is left over is the colour of the dog, for when it is looked at from
  // so far away that the pieces run together.
  const sum = [0, 0, 0, 0];
  for (let i = 0; i < dots.length; i += 4 * 97) {
    if (dots[i + 3]) {
      sum[0] += dots[i];
      sum[1] += dots[i + 1];
      sum[2] += dots[i + 2];
      sum[3]++;
    }
  }
  for (let i = 0; i < dots.length; i += 4) {
    if (!dots[i + 3]) {
      dots[i] = sum[0] / sum[3];
      dots[i + 1] = sum[1] / sum[3];
      dots[i + 2] = sum[2] / sum[3];
      dots[i + 3] = 160;
    }
  }
  return pictureOf(dots, n);
}

function furry(
  renderer: THREE.WebGLRenderer,
  skin: THREE.SkinnedMesh,
  look: FurLook,
): Array<THREE.SkinnedMesh> {
  const geo = skin.geometry;
  hairIn(geo);
  const n = geo.attributes.position.count;
  const grown = (shell: number): Float32Array =>
    threes(
      ask(
        renderer,
        geo,
        1,
        {...look, shell: {value: shell}},
        `uniform float shell;\n${VERTEX}`,
        `${GROW}\nvAnswer = vec4(transformed - position, 1.0);`,
      ),
      n,
    );
  const {position, normal, color} = geo.attributes;
  const out = (by: Float32Array): Float32Array =>
    by.map(
      (value, i) => value + position.getComponent(Math.floor(i / 3), i % 3),
    );
  const flat = flatten(out(grown(0.5)), geo.index!.array);

  const laid = new THREE.BufferGeometry();
  laid.setIndex(flat.index);
  laid.setAttribute("uv", new THREE.BufferAttribute(flat.uv, 2));
  for (const name of Object.keys(geo.attributes)) {
    laid.setAttribute(name, pick(geo.attributes[name], flat.from));
  }
  if (color.itemSize === 4) {
    laid.setAttribute("color", pick(color, flat.from));
  }
  const map = picture(renderer, laid, look);

  const same = {
    index: laid.index,
    normal: pick(normal, flat.from),
    uv: laid.attributes.uv,
    skinIndex: pick(geo.attributes.skinIndex, flat.from, true),
    skinWeight: laid.attributes.skinWeight,
  };
  return Array.from({length: BAKE.layers + 1}, (_, i) => {
    const shell = i / BAKE.layers;
    const layer = new THREE.BufferGeometry();
    const {index, ...rest} = same;
    layer.index = index;
    const at = new THREE.BufferAttribute(out(grown(shell)), 3);
    layer.setAttribute("position", pick(at, flat.from));
    for (const [name, attribute] of Object.entries(rest)) {
      layer.setAttribute(name, attribute);
    }
    const mat = new THREE.MeshStandardMaterial({
      map,
      roughness: 1,
      alphaTest: i ? THREE.MathUtils.lerp(BAKE.faint, 1, shell) : 0,
    });
    mat.name = i ? `fur ${i}` : "skin";
    const mesh = new THREE.SkinnedMesh(layer, mat);
    mesh.name = mat.name;
    return mesh;
  });
}

/** How many dots each rope has along it and across it, and how many go in a
 *  row. */
const STRIP = {long: 128, tall: 4, across: 16} as const;

function roped(
  renderer: THREE.WebGLRenderer,
  lines: THREE.LineSegments,
  look: FurLook,
): THREE.SkinnedMesh {
  const {mesh, path, paint, condition, left} = ropesFrom(lines.geometry, look);
  const geo = mesh.geometry as THREE.InstancedBufferGeometry;
  const uniforms = {
    uPath: {value: path},
    uPaint: {value: paint},
    uCondition: {value: condition},
    uNoise: look.uNoise,
  };
  const each = geo.attributes.position.count;
  const n = geo.instanceCount;
  const answer = (body: string): Float32Array =>
    threes(
      ask(renderer, geo, n, uniforms, ROPE_VERTEX, `${HANG}\n${body}`),
      n * each,
    );
  const index: Array<number> = [];
  const own = geo.index!.array;
  for (let i = 0; i < n; i++) {
    // Next to nothing left of it is nothing at all.
    if (left.getX(i) > 0.03) {
      for (let k = 0; k < own.length; k++) {
        index.push(own[k] + i * each);
      }
    }
  }
  const out = new THREE.BufferGeometry();
  out.setIndex(index);
  const set = (name: string, from: Float32Array): void => {
    out.setAttribute(name, new THREE.BufferAttribute(from, 3));
  };
  set("position", answer("vAnswer = vec4(middle + round * girth, 1.0);"));
  set("normal", answer("vAnswer = vec4(normalize(round), 1.0);"));

  // Each has a strip of the picture to itself, from its root to its end. They
  // are the same all the way round.
  const {long, tall, across} = STRIP;
  const w = long * across;
  const h = Math.ceil(n / across) * tall;
  const uv = new Float32Array(n * each * 2);
  const down = geo.attributes.position;
  for (let i = 0; i < n * each; i++) {
    const rope = Math.floor(i / each);
    uv[i * 2] =
      (((rope % across) + 0.03 + down.getY(i % each) * 0.94) * long) / w;
    uv[i * 2 + 1] = ((Math.floor(rope / across) + 0.5) * tall) / h;
  }
  out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  const target = new THREE.WebGLRenderTarget(w, h, {depthBuffer: false});
  const strips = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `${ROPE_VERTEX}
      void main() {
        ${HANG}
        // Its two ends reach a little further, so that nothing shows between.
        vec2 spot = vec2(float(gl_InstanceID % ${across}) + 0.03 + position.y * 0.94,
          float(gl_InstanceID / ${across}) + 0.5 + position.x * 0.6);
        spot.x += position.y < 0.001 ? -0.03 : position.y > 0.999 ? 0.03 : 0.0;
        gl_Position = vec4(spot / vec2(${across}.0, ${(h / tall).toFixed(1)}) * 2.0 - 1.0, 0.0, 1.0);
      }`,
    fragmentShader: `precision highp float;
      varying vec3 vPaint;
      varying vec4 vCondition;
      varying float vDown;
      varying float vOwn;
      uniform highp sampler3D uNoise;
      ${WRITTEN}
      void main() {
        vec4 diffuseColor = vec4(1.0);
        ${ROPE_PAINT}
        gl_FragColor = vec4(written(diffuseColor.rgb), 1.0);
      }`,
    blending: THREE.NoBlending,
    depthTest: false,
    side: THREE.DoubleSide,
  });
  const laid = new THREE.Mesh(geo, strips);
  laid.frustumCulled = false;
  draw(renderer, laid, target);
  strips.dispose();
  const map = pictureOf(dotsOf(renderer, target), w);

  const which = Array.from({length: n * each}, (_, i) => Math.floor(i / each));
  const {skinIndex, skinWeight} = geo.attributes;
  out.setAttribute("skinIndex", pick(skinIndex, which, true));
  out.setAttribute("skinWeight", pick(skinWeight, which));
  const mat = new THREE.MeshStandardMaterial({
    map,
    roughness: 1,
  });
  const made = new THREE.SkinnedMesh(out, mat);
  made.name = mat.name = NAMES.ropes;
  for (const picture of [path, paint, condition]) {
    picture.dispose();
  }
  return made;
}

/** Numbers written small, as we do, are more than some apps can read. */
function plain(root: THREE.Object3D): void {
  const seen = new Map<unknown, THREE.BufferAttribute>();
  root.traverse(o => {
    if (o instanceof THREE.Mesh) {
      const {attributes} = o.geometry as THREE.BufferGeometry;
      const {normal} = attributes;
      if (normal && !(normal.array instanceof Float32Array)) {
        const long =
          seen.get(normal) ??
          pick(
            normal,
            Array.from({length: normal.count}, (_, i) => i),
          );
        seen.set(normal, long);
        const v = new THREE.Vector3();
        for (let i = 0; i < long.count; i++) {
          v.fromBufferAttribute(long, i)
            .normalize()
            .toArray(long.array, i * 3);
        }
        attributes.normal = long;
      }
    }
  });
}

/** Makes the file. It takes a second or so, all at once. */
export async function bake(
  renderer: THREE.WebGLRenderer,
  model: ArrayBuffer,
): Promise<ArrayBuffer> {
  const {scene} = await new GLTFLoader().parseAsync(model, "");
  const skin = scene.getObjectByName(NAMES.coat) as THREE.SkinnedMesh;
  const dog = skin.parent!;
  const about = dog.userData as About;
  const look = furLook();
  look.uCurl.value = about.curl;
  look.uDrape.value = about.drape;
  look.uCords.value = about.cords;
  const {skeleton} = skin;
  const wear = furry(renderer, skin, look);
  const lines = scene.getObjectByName(NAMES.ropes);
  if (lines instanceof THREE.LineSegments) {
    wear.push(roped(renderer, lines, look));
    lines.removeFromParent();
  }
  skin.removeFromParent();
  plain(dog);
  for (const mesh of wear) {
    mesh.bind(skeleton, new THREE.Matrix4());
    dog.add(mesh);
  }
  dog.name = about.called || about.breed;
  dog.userData = {};
  return (await new GLTFExporter().parseAsync(dog, {
    binary: true,
  })) as ArrayBuffer;
}
