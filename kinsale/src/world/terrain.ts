import {plain} from "../render/plain";
import {type Ground, leaveGround} from "../render/distant";
import * as THREE from "three";
import {breathe} from "../core/breathe";
import {letGo} from "../core/letGo";
import {waysIn} from "./paths";
import {
  GROUND,
  PATHS,
  Quality,
  REMEMBRANCE,
  SAINT_ELTINS,
  SCILLY,
  TENNIS_CLUB,
} from "../config";
import {onCard, rng, sendPicture, sendToCard} from "../render/builder";
import {SURFACE_GLSL, dress} from "../render/lit";
import {NOISE_GLSL} from "../render/noise";
import {LAYER, Surfaces} from "../render/surfaces";
import {townness} from "./buildings";
import {SHORE_GLSL, Shore} from "./shore";
import {ROADSIDE_GLSL} from "./streets";
import {trackShape} from "./school";
import {inSaintEltins} from "./saintEltinsPlan";
import {penCorners} from "./tennisClub";
import {AREA_KINDS, AreaKind, Grid, LINE, MapData} from "./mapData";

// The ground: one detailed sheet under the town and the harbour, a coarse one
// out to the horizon, and the picture painted on the detailed one.

/** What each kind of mapped area is painted, and how solidly. Laid down in
 *  this order, so a car park inside a housing estate ends up on top. */
const AREA_PAINT: Array<[AreaKind, string, number]> = [
  ["farmland", "#86a84f", 0.55],
  ["meadow", "#7fa650", 0.6],
  ["stubble", "#c3b27c", 0.92],
  ["heath", "#8a9a55", 0.7],
  ["residential", "#8a9a70", 0.3],
  ["grass", "#73a44c", 0.8],
  ["golf", "#79ad52", 0.8],
  ["park", "#6c9e4a", 0.8],
  ["school", "#9a9d86", 0.45],
  ["commercial", "#9c9a8e", 0.6],
  ["farmyard", "#9a927c", 0.75],
  ["construction", "#a39679", 0.8],
  ["cemetery", "#7f9a62", 0.85],
  ["wetland", "#857a57", 0.85],
  ["scrub", "#4d7036", 0.92],
  ["wood", "#456f36", 0.9],
  ["rock", "#8a8473", 0.9],
  ["beach", "#b7ad95", 1],
  ["sand", "#d8c797", 1],
  // Before the pitch inside it, which is painted over its middle.
  ["track", "#b5503f", 1],
  ["pitch", "#69a548", 1],
  ["court", "#3f72b0", 1],
  ["yard", "#b9b7ae", 1],
  ["tarmac", "#75716f", 1],
  ["garden", "#6f9f4a", 0.9],
  ["playground", "#b9a67c", 0.9],
  ["parking", "#77797a", 0.95],
];

/** Kinds laid down again after the yards round the buildings. */
const GREENS: ReadonlySet<AreaKind> = new Set<AreaKind>([
  "park",
  "grass",
  "garden",
  "cemetery",
  "beach",
  "track",
  "pitch",
  "court",
  "playground",
  "parking",
  "tarmac",
  "yard",
]);

/** Pasture, mostly, in the handful of greens a Cork hillside comes in; now
 *  and then a field of barley or one just cut for silage. */
const FIELD_TINTS = [
  "#7fae4c",
  "#76a548",
  "#88b454",
  "#6f9c45",
  "#93b85a",
  "#7ba84a",
  "#a3b85e",
  "#c2b56a",
  "#8fae58",
];

export interface Terrain {
  group: THREE.Group;
  /** The two pictures of the ground from above, for whatever grows on it. */
  colour: THREE.Texture;
  made: THREE.Texture;
  /** Whether a spot is painted as something with no grass on it: paving,
   *  tarmac, rock or sand. */
  hard(x: number, z: number): boolean;
  /** Draws each square of ground no more finely than can be seen. */
  /** `share` is how far off it goes to fewer posts, against the usual. */
  update(eye: THREE.Vector3, share: number): void;
}

/** What each kind of ground is made of, as a colour on the second picture:
 *  red is tarmac, green is paving or concrete, blue is sand, earth and
 *  shingle. Anything not here is grass of one sort or another. */
const AREA_MADE: Partial<Record<AreaKind, string>> = {
  // Too faint to be earth: it only tells the shader these are fields.
  farmland: "#000022",
  meadow: "#000022",
  stubble: "#000022",
  // And a little more of it, that this is grown over however sheer.
  scrub: "#00002b",
  wood: "#000022",
  farmyard: "#00c040",
  construction: "#0040b0",
  rock: "#0000ff",
  beach: "#0000ff",
  sand: "#0000ff",
  track: "#d00000",
  court: "#d00000",
  yard: "#00e000",
  playground: "#4000a0",
  parking: "#ff0000",
  tarmac: "#ff0000",
  commercial: "#309000",
  school: "#204000",
};

export async function buildTerrain(
  map: MapData,
  stacks: Surfaces,
  mask: THREE.DataTexture,
  shore: Shore,
  maxAnisotropy: number,
  quality: Quality,
): Promise<Terrain> {
  const group = new THREE.Group();
  const picture = (canvas: HTMLCanvasElement, srgb: boolean): THREE.Texture => {
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.anisotropy = maxAnisotropy;
    // At once: this is hundreds of megabytes on a laptop, and the next one
    // is to be painted yet.
    sendPicture(texture);
    return texture;
  };
  const colour = picture(
    await paintGround(map, shore, quality.ground, false),
    true,
  );
  await breathe();
  const madeOf = await paintGround(map, shore, quality.made, true);
  await breathe();
  const hard = hardGround(madeOf, map.ground);
  const made = picture(madeOf, false);
  const stacked = {
    surfaceColour: {value: stacks.colour},
    surfaceRelief: {value: stacks.relief},
  };
  const material = dress(new THREE.MeshStandardMaterial({map: colour}), {
    whole: true,
    uniforms: {
      ...stacked,
      madeOf: {value: made},
      roadMask: {value: mask},
      shoreEdge: {value: shore.edge},
    },
    fragmentPars: /* glsl */ `
      ${SURFACE_GLSL}
      uniform sampler2D madeOf;
      ${ROADSIDE_GLSL(map.ground)}
      ${SHORE_GLSL(map.ground)}
      // One material at two sizes, turned against itself, so that the eye
      // does not find the repeat.
      // Further off than this none of it can be made out, and its average
      // is a single look where the picture itself is dozens.
      float groundAway;
      vec3 ground(float layer, vec2 p, float size) {
        if (groundAway > ${GROUND.plainFrom.toFixed(1)}) {
          vec3 m = textureLod(surfaceColour, vec3(0.5, 0.5, layer), 12.0).rgb;
          m = m * m * 1.2;
          return m * (0.55 + 0.45 * m / 0.75);
        }
        vec2 q = mat2(0.8, -0.6, 0.6, 0.8) * p;
        vec3 a = surfColour(p / size, layer).rgb;
        vec3 b = surfColour(q / (size * 3.7), layer).rgb;
        return a * (0.55 + 0.45 * b / 0.75);
      }`,
    colour: /* glsl */ `
      // Cut away where there is a road, except for a ragged edge of grass.
      vec4 blot = texture(surfaceColour, vec3(vWorld.xz * 0.21, ${LAYER.noise}.0));
      if (inlandOf(vWorld.xz) < 0.0) discard;
      float outside = roadsideAt(vWorld.xz);
      if (outside < -0.62 + 0.5 * blot.b) discard;
      vec3 tint = diffuseColor.rgb;
      vec3 k = texture2D(madeOf, vMapUv).rgb;
      // The lie of the hill, eased from post to post. Taken from the flat
      // triangle instead, a cliff that runs across the grid comes out as a
      // row of shark's teeth.
      vec3 slope = inverseTransformDirection(normalize(vNormal), viewMatrix);
      float steep = 1.0 - abs(slope.y);
      vec3 blots = texture(surfaceColour, vec3(vWorld.xz * 0.017, ${LAYER.noise}.0)).rgb;
      // The edge between two materials follows the lie of them, not a blur.
      vec3 sharp = clamp((k - 0.5) * 3.2 + (blot.r - 0.5) * 1.6 + 0.5, 0.0, 1.0);
      float rocky = smoothstep(0.22, 0.4, steep + (blot.r - 0.5) * 0.16 + (blots.g - 0.5) * 0.3
        // Wet rock stays bare, but a bank clear of the spray grows over.
        - 0.13 * smoothstep(2.6, 4.5, vWorld.y)
        // And one the map says is overgrown is overgrown, however steep.
        // Under scrub even a cliff is: ivy hangs down the face of it.
        - (0.3 * smoothstep(0.07, 0.12, k.b) + 0.6 * smoothstep(0.145, 0.165, k.b)) * smoothstep(2.6, 4.5, vWorld.y));
      float tar = sharp.r, pave = sharp.g * (1.0 - tar), earth = sharp.b * (1.0 - tar) * (1.0 - pave);
      vec2 p = vWorld.xz;
      float away = length(vViewPosition);
      groundAway = away;
      bool closeBy = away < ${GROUND.plainFrom.toFixed(1)};
      vec3 grass = ground(${LAYER.grass}.0, p, 3.0);
      grass = mix(vec3(0.72), grass, 0.35 + 0.65 * exp(-away * 0.012));
      // Long and short, lush and dry.
      grass *= mix(vec3(0.84, 0.92, 0.8), vec3(1.16, 1.06, 0.98), smoothstep(0.3, 0.7, blots.r)) * (0.8 + 0.4 * blot.r);
      vec3 c = tint * grass * vec3(0.82, 0.74, 0.7);
      vec2 lean = vec2(0.5);
      if (closeBy) lean = texture(surfaceRelief, vec3(p / 3.0, ${LAYER.grass}.0)).rg;
      float hard = 0.95;
      if (earth > 0.01) {
        float wet = smoothstep(1.4, 0.2, vWorld.y);
        vec3 sand = ground(${LAYER.sand}.0, p, 4.0) * 1.1;
        vec3 shingle = ground(${LAYER.gravel}.0, p, 2.0) * 1.25;
        vec3 e = mix(sand, shingle, smoothstep(0.42, 0.6, blots.g + (blot.r - 0.5) * 0.5) * (1.0 - smoothstep(0.35, 0.6, tint.r)));
        e *= tint * mix(1.0, 0.52, wet);
        c = mix(c, e, earth);
        if (closeBy) lean = mix(lean, texture(surfaceRelief, vec3(p / 4.0, ${LAYER.sand}.0)).rg, earth);
        hard = mix(hard, mix(0.95, 0.35, wet), earth);
      }
      if (pave > 0.01) {
        vec3 e = ground(${LAYER.concrete}.0, p, 4.0) * mix(vec3(0.3, 0.29, 0.27), tint, 0.35) * 1.15;
        // Moss and weeds in the corners nobody walks.
        e = mix(e, vec3(0.09, 0.1, 0.06), 0.2 * smoothstep(0.55, 0.75, blot.r * 0.6 + blots.b * 0.5));
        c = mix(c, e, pave);
        if (closeBy) lean = mix(lean, texture(surfaceRelief, vec3(p / 4.0, ${LAYER.concrete}.0)).rg, pave);
      }
      if (tar > 0.01) {
        float painted = smoothstep(0.02, 0.09, max(tint.r, max(tint.g, tint.b)) - min(tint.r, min(tint.g, tint.b)));
        vec3 e = ground(${LAYER.tarmac}.0, p, 3.0) * mix(vec3(0.15), tint, 0.2 + 0.8 * painted) * 1.2;
        c = mix(c, e, tar);
        if (closeBy) lean = mix(lean, texture(surfaceRelief, vec3(p / 3.0, ${LAYER.tarmac}.0)).rg, tar);
      }
      float cliff = rocky * (1.0 - max(tar, pave));
      vec2 onFace = abs(slope.x) > abs(slope.z) ? vWorld.zy : vWorld.xy;
      onFace = vec2(onFace.x, -onFace.y) / 8.0;
      if (cliff > 0.01) {
        vec3 e = surfColour(onFace, ${LAYER.rock}.0).rgb * vec3(0.33, 0.3, 0.26) * 1.5;
        // Weed below the tide line, lichen above it.
        e = mix(e, vec3(0.05, 0.055, 0.03) * (0.5 + e * 3.0), smoothstep(1.3, 0.4, vWorld.y));
        e = mix(e, vec3(0.2, 0.24, 0.09), 0.55 * smoothstep(0.5, 0.7, blot.r) * smoothstep(1.5, 5.0, vWorld.y));
        c = mix(c, e, cliff);
        if (closeBy) lean = mix(lean, texture(surfaceRelief, vec3(onFace, ${LAYER.rock}.0)).rg, cliff);
      }
      vec2 leanUv = cliff > 0.5 ? onFace : p;
      diffuseColor.rgb = c;`,
    rough: "roughnessFactor = hard;",
    bend: "normal = tilt(normal, (lean * 2.0 - 1.0) * exp(-away * 0.006), leanUv, -vViewPosition);",
  });
  // Cut in squares, so that the ones out of sight are not drawn, nor the
  // ones at the bottom of the harbour ever. The hills shade each other, and
  // a cliff shades the beach under it.
  const few: Array<Ground> = [];
  const pieces = (
    await squares(
      map.ground,
      GROUND.farPerMetre * quality.detail,
      quality.far.posts,
      few,
    )
  ).map(looks =>
    looks.map(({geometry, from}) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.receiveShadow = mesh.castShadow = true;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
      return {mesh, from};
    }),
  );
  for (const square of few) {
    square.real = pieces[square.of].map(({mesh}) => mesh);
  }
  leaveGround(few, {map: {value: colour}, madeOf: {value: made}});
  // The ways of drawing each share their lists, so one will do.
  sendToCard(pieces.map(looks => looks[0].mesh.geometry));
  const update = (eye: THREE.Vector3, share: number): void => {
    for (const looks of pieces) {
      const box = looks[0].mesh.geometry.boundingBox as THREE.Box3;
      const away = box.distanceToPoint(eye);
      let best = 0;
      looks.forEach((l, i) => {
        l.mesh.visible = false;
        if (away >= l.from * share) {
          best = i;
        }
      });
      looks[best].mesh.visible = true;
    }
  };

  // The country beyond: no hedges are mapped out there, so the shader makes
  // some up — a patchwork of fields, each its own green.
  const country = sheet(map.far, quality.far.country);
  const pars = `${SURFACE_GLSL}\n${NOISE_GLSL}`;
  const patchwork = /* glsl */ `
          vec3 blots = texture(surfaceColour, vec3(vWorld.xz * 0.0041, ${LAYER.noise}.0)).rgb;
          if (vWorld.y > 0.6) {
            vec4 f = cells((vWorld.xz + (blots.rb - 0.5) * 60.0) / 9600.0, ivec2(64, 80), 0.85, 401);
            vec3 r = hash3(ivec2(f.zw), 402);
            diffuseColor.rgb *= mix(vec3(0.72, 0.86, 0.66), vec3(1.3, 1.12, 0.9), r.x) * (0.86 + 0.28 * blots.g);
            if (r.y < 0.1) diffuseColor.rgb = vec3(0.42, 0.33, 0.14);
            float hedge = smoothstep(0.045, 0.02, f.x);
            float wood = step(0.93, r.z);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.065, 0.022) * (0.7 + blots.b), max(hedge * 0.9, wood));
          }`;
  const grassy = quality.far.simply
    ? plain({
        shade: quality.far.shade,
        vertexColors: true,
        uniforms: stacked,
        vertexShader: /* glsl */ `
          varying vec3 vWorld, vTint;
          void main() {
            vWorld = position;
            vTint = color;
            shine(position, normalize(normal));
            gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vWorld, vTint;
          ${pars}
          void main() {
            vec4 diffuseColor = vec4(vTint, 1.0);
            ${patchwork}
            gl_FragColor = vec4(lit(diffuseColor.rgb), 1.0);
          }`,
      })
    : dress(
        new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.95}),
        {whole: true, uniforms: stacked, fragmentPars: pars, colour: patchwork},
      );
  // They share their lists, so one takes the others' with it.
  sendToCard(country.slice(0, 1));
  for (const geometry of country) {
    const far = new THREE.Mesh(geometry, grassy);
    far.receiveShadow = true;
    far.matrixAutoUpdate = false;
    group.add(far);
  }
  return {group, colour, made, hard, update};
}

/**
 * What was painted as hard, kept to be asked about once the picture itself has
 * gone to the graphics card: one bit for each spot of it, as a list of whole
 * pixels would be megabytes. The paving round the houses and along the quays
 * is nowhere but in that picture.
 */
function hardGround(
  picture: HTMLCanvasElement,
  g: Grid,
): (x: number, z: number) => boolean {
  const size = Math.min(GROUND.hardKept, picture.width);
  const bits = new Uint8Array((size * size) / 8);
  // A strip at a time, for the same reason.
  const deep = 128;
  const strip = document.createElement("canvas");
  strip.width = size;
  strip.height = deep;
  const ctx = strip.getContext("2d", {willReadFrequently: true});
  if (!ctx) {
    throw new Error("no 2D canvas to read the ground from");
  }
  for (let top = 0; top < size; top += deep) {
    ctx.drawImage(picture, 0, -top, size, size);
    const {data} = ctx.getImageData(0, 0, size, deep);
    for (let k = 0; k < size * deep; k++) {
      // As the shader has it: past half way it is that and not grass.
      const p = k * 4;
      if (Math.max(data[p], data[p + 1], data[p + 2]) > 127) {
        const n = top * size + k;
        bits[n >> 3] |= 1 << (n & 7);
      }
    }
    letGo(data);
  }
  strip.width = strip.height = 0;
  const sx = size / ((g.width - 1) * g.cell);
  const sz = size / ((g.height - 1) * g.cell);
  return (x, z) => {
    const i = Math.floor((x - g.x0) * sx);
    const j = Math.floor((z - g.z0) * sz);
    if (i < 0 || j < 0 || i >= size || j >= size) {
      return false;
    }
    const n = j * size + i;
    return (bits[n >> 3] & (1 << (n & 7))) !== 0;
  };
}

/** One way of drawing a square of ground, and how far off it has to be for
 *  nobody to be able to tell it from the first. */
interface Look {
  geometry: THREE.BufferGeometry;
  from: number;
}

/** Which way the ground faces at a post. */
function facing(g: Grid, i: number, j: number, out: THREE.Vector3): void {
  const at = (u: number, v: number): number =>
    g.h[
      Math.min(g.height - 1, Math.max(0, v)) * g.width +
        Math.min(g.width - 1, Math.max(0, u))
    ];
  const dx = (at(i + 1, j) - at(i - 1, j)) / (2 * g.cell);
  const dz = (at(i, j + 1) - at(i, j - 1)) / (2 * g.cell);
  out.set(-dx, 1, -dz).normalize();
}

/** The ground a square of it at a time, and each square again using only
 *  every second post, fourth and eighth. Most of the country is so smooth
 *  that it makes no difference a field away.
 *
 *  Each has its own corners, and few enough of them to be counted in two
 *  bytes; and there are none for the bottom of the harbour. */
async function squares(
  g: Grid,
  farPerMetre: number,
  /** Nor from further off than these, metres, from any more than every second,
   *  fourth and eighth post, whatever that moves. */
  most: ReadonlyArray<number>,
  few: Array<Ground>,
): Promise<Array<Array<Look>>> {
  const side = 64;
  const out: Array<Array<Look>> = [];
  // Which corners go together is the same for every square of a size, and was
  // two fifths of all that the ground takes: so they share the one list.
  const known = new Map<string, THREE.BufferAttribute>();
  const across = g.width - 1;
  const down = g.height - 1;
  const n = new THREE.Vector3();
  for (let j0 = 0; j0 < down; j0 += side) {
    for (let i0 = 0; i0 < across; i0 += side) {
      await breathe();
      const i1 = Math.min(across, i0 + side);
      const j1 = Math.min(down, j0 + side);
      const wide = i1 - i0 + 1;
      const corners = wide * (j1 - j0 + 1);
      const positions = new Float32Array(corners * 3);
      const normals = new Int16Array(corners * 4);
      const uvs = new Uint16Array(corners * 2);
      let k = 0;
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++, k++) {
          positions[k * 3] = g.x0 + i * g.cell;
          positions[k * 3 + 1] = g.h[j * g.width + i];
          positions[k * 3 + 2] = g.z0 + j * g.cell;
          facing(g, i, j, n);
          normals[k * 4] = Math.round(n.x * 32767);
          normals[k * 4 + 1] = Math.round(n.y * 32767);
          normals[k * 4 + 2] = Math.round(n.z * 32767);
          uvs[k * 2] = Math.round((i / across) * 65535);
          uvs[k * 2 + 1] = Math.round((1 - j / down) * 65535);
        }
      }
      const box = new THREE.Box3().setFromArray(positions);
      if (box.max.y < GROUND.unseenBelow) {
        letGo(positions, normals, uvs);
        continue;
      }
      const lists = [{list: rowsOf(i0, j0, i1, j1), off: 0}];
      for (const step of [2, 4, 8]) {
        // A square at the far edge of the map may not divide up evenly.
        if ((i1 - i0) % step || (j1 - j0) % step) {
          break;
        }
        lists.push(coarser(g, i0, j0, i1, j1, step));
      }
      const size = `${i1 - i0} ${j1 - j0}`;
      let index = known.get(size);
      if (!index) {
        // All the ways of drawing it end to end, each using its own part.
        const all = new Uint16Array(
          lists.reduce((sum, {list}) => sum + list.length, 0),
        );
        let at = 0;
        for (const {list} of lists) {
          all.set(list, at);
          at += list.length;
        }
        index = onCard(all, 1);
        known.set(size, index);
      }
      const faces = index;
      const from = lists.map(({off}, i) =>
        i ? Math.min(off * farPerMetre, most[i - 1]) : 0,
      );
      // One that does not divide up evenly has none to give.
      const even = lists.length === 4;
      few.push(
        even
          ? fewPosts(positions, normals, uvs, wide, box, out.length, [
              from[2],
              from[3],
            ])
          : {
              box,
              of: out.length,
              real: [],
              pos: new Float32Array(0),
              nor: new Int16Array(0),
              uv: new Uint16Array(0),
              lists: [],
            },
      );
      const shared = {
        position: onCard(positions, 3),
        normal: onCard(normals, 4, true),
        uv: onCard(uvs, 2, true),
      };
      let start = 0;
      out.push(
        lists.map(({list}, i): Look => {
          const geometry = new THREE.BufferGeometry();
          for (const [name, attribute] of Object.entries(shared)) {
            geometry.setAttribute(name, attribute);
          }
          geometry.setIndex(faces);
          geometry.setDrawRange(start, list.length);
          geometry.boundingBox = box;
          geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
          start += list.length;
          return {geometry, from: from[i]};
        }),
      );
      letGo(...lists.map(({list}) => list));
    }
  }
  return out;
}

/** Every fourth post of a square, by themselves, for when it is drawn with all
 *  the rest that is far off: see render/distant.ts. */
function fewPosts(
  positions: Float32Array,
  normals: Int16Array,
  uvs: Uint16Array,
  wide: number,
  box: THREE.Box3,
  of: number,
  from: readonly [number, number],
): Ground {
  const step = 4;
  const w = (wide - 1) / step + 1;
  const h = (positions.length / 3 / wide - 1) / step + 1;
  const pos = new Float32Array(w * h * 3);
  const nor = new Int16Array(w * h * 4);
  const uv = new Uint16Array(w * h * 2);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      const a = (j * wide + i) * step;
      pos.set(positions.subarray(a * 3, a * 3 + 3), k * 3);
      nor.set(normals.subarray(a * 4, a * 4 + 4), k * 4);
      uv.set(uvs.subarray(a * 2, a * 2 + 2), k * 2);
    }
  }
  const list = (by: number): Array<number> => {
    const index: Array<number> = [];
    for (let j = 0; j < h - 1; j += by) {
      for (let i = 0; i < w - 1; i += by) {
        const a = j * w + i;
        const b = a + w * by;
        index.push(a, b, a + by, a + by, b, b + by);
      }
    }
    return index;
  };
  return {
    box,
    of,
    real: [],
    pos,
    nor,
    uv,
    lists: [
      {index: list(2), from: from[1], start: 0},
      {index: list(1), from: from[0], start: 0},
    ],
  };
}

/** A square of the grid by every `step`th post, and the furthest out, metres,
 *  that this puts any of the posts it leaves out. */
function coarser(
  g: Grid,
  i0: number,
  j0: number,
  i1: number,
  j1: number,
  step: number,
): {list: Uint16Array; off: number} {
  const wide = i1 - i0 + 1;
  const list = new Uint16Array((((i1 - i0) * (j1 - j0)) / step / step) * 6);
  let n = 0;
  let off = 0;
  for (let j = j0; j < j1; j += step) {
    for (let i = i0; i < i1; i += step) {
      const a = j * g.width + i;
      const b = a + step;
      const c = a + step * g.width;
      const d = c + step;
      // Counted from the square's own first corner.
      const p = (j - j0) * wide + (i - i0);
      const q = p + step * wide;
      list.set([p, q, p + step, p + step, q, q + step], n);
      n += 6;
      for (let v = 0; v <= step; v++) {
        for (let u = 0; u <= step; u++) {
          const s = u / step;
          const t = v / step;
          const flat =
            s + t <= 1
              ? g.h[a] + (g.h[b] - g.h[a]) * s + (g.h[c] - g.h[a]) * t
              : g.h[d] +
                (g.h[c] - g.h[d]) * (1 - s) +
                (g.h[b] - g.h[d]) * (1 - t);
          off = Math.max(off, Math.abs(flat - g.h[a + v * g.width + u]));
        }
      }
    }
  }
  return {list, off};
}

/** The triangles of a square of the grid, by its own corners. Split the way
 *  `heightAt` reads it: from its north-east corner to its south-west. */
function rowsOf(
  i0: number,
  j0: number,
  i1: number,
  j1: number,
): Uint16Array | Uint32Array {
  const wide = i1 - i0 + 1;
  const size = (i1 - i0) * (j1 - j0) * 6;
  const list =
    wide * (j1 - j0 + 1) > 65535
      ? new Uint32Array(size)
      : new Uint16Array(size);
  let p = 0;
  for (let j = 0; j < j1 - j0; j++) {
    for (let i = 0; i < i1 - i0; i++) {
      const a = j * wide + i;
      const b = a + wide;
      list[p++] = a;
      list[p++] = b;
      list[p++] = a + 1;
      list[p++] = b;
      list[p++] = b + 1;
      list[p++] = a + 1;
    }
  }
  return list;
}

/** Squares of the country beyond, each way, that are drawn by themselves. */
const COUNTRY = 6;

/** The country beyond, which is one coarse grid, coloured by its corners. In
 *  squares, as most of it is behind the camera, and it is more triangles than
 *  a street of houses. */
function sheet(
  g: Grid,
  /** From every one of its posts, or every second. */
  by: number,
): Array<THREE.BufferGeometry> {
  const n = g.width * g.height;
  const positions = new Float32Array(n * 3);
  const normals = new Float32Array(n * 3);
  const colors = new Float32Array(n * 3);
  const color = new THREE.Color();
  const low = new THREE.Color(0x6d9549);
  const high = new THREE.Color(0x86a25a);
  const bed = new THREE.Color(GROUND.seabedDeep);
  const up = new THREE.Vector3();
  for (let j = 0; j < g.height; j++) {
    for (let i = 0; i < g.width; i++) {
      const k = j * g.width + i;
      positions[k * 3] = g.x0 + i * g.cell;
      positions[k * 3 + 1] = g.h[k];
      positions[k * 3 + 2] = g.z0 + j * g.cell;
      facing(g, i, j, up);
      up.toArray(normals, k * 3);
      if (g.h[k] < 0) {
        color.copy(bed);
      } else {
        color.copy(low).lerp(high, Math.min(1, g.h[k] / 140));
      }
      color.toArray(colors, k * 3);
    }
  }
  const across = g.width - 1;
  const down = g.height - 1;
  const all = new Uint32Array(across * down * 6);
  const parts: Array<{start: number; count: number; box: THREE.Box3}> = [];
  const corner = new THREE.Vector3();
  const side = Math.ceil(Math.max(across, down) / COUNTRY / by) * by;
  let used = 0;
  for (let j0 = 0; j0 < down; j0 += side) {
    for (let i0 = 0; i0 < across; i0 += side) {
      const i1 = Math.min(across, i0 + side);
      const j1 = Math.min(down, j0 + side);
      const start = used;
      const box = new THREE.Box3();
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const a = j * g.width + i;
          box.expandByPoint(corner.fromArray(positions, a * 3));
          if (i < i1 && j < j1 && !((i - i0) % by) && !((j - j0) % by)) {
            const b = a + g.width * Math.min(by, j1 - j);
            const on = Math.min(by, i1 - i);
            all.set([a, b, a + on, b, b + on, a + on], used);
            used += 6;
          }
        }
      }
      parts.push({start, count: used - start, box});
    }
  }
  const shared = {
    position: onCard(positions, 3),
    normal: onCard(normals, 3),
    color: onCard(colors, 3),
  };
  const index = onCard(all, 1);
  return parts.map(({start, count, box}) => {
    const geometry = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(shared)) {
      geometry.setAttribute(name, attribute);
    }
    geometry.setIndex(index);
    geometry.setDrawRange(start, count);
    geometry.boundingBox = box;
    geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return geometry;
  });
}

/**
 * The picture on the ground, in three coats.
 *
 * First what the ground is from its shape alone: sea bed shading down into
 * the deep, bare rock along the tide line and on anything steep, grass
 * everywhere else. Then the fields, each its own green. Then everything the
 * map has an outline for.
 *
 * With `made`, the same shapes in the same places, but painted with what the
 * ground is made of and not what colour it is: see AREA_MADE.
 */
async function paintGround(
  map: MapData,
  shore: Shore,
  size: number,
  made: boolean,
): Promise<HTMLCanvasElement> {
  const g = map.ground;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("no 2D canvas to paint the ground on");
  }
  const sx = size / ((g.width - 1) * g.cell);
  const sz = size / ((g.height - 1) * g.cell);
  const px = (x: number): number => (x - g.x0) * sx;
  const pz = (z: number): number => (z - g.z0) * sz;

  // ---- coat one: from the shape of the ground -----------------------------
  const base = document.createElement("canvas");
  base.width = g.width;
  base.height = g.height;
  const bctx = base.getContext("2d");
  if (!bctx) {
    throw new Error("no 2D canvas to paint the ground on");
  }
  const image = bctx.createImageData(g.width, g.height);
  const grass = new THREE.Color(GROUND.grass);
  const rock = new THREE.Color(GROUND.rock);
  const tideline = new THREE.Color(GROUND.shore);
  const shallow = new THREE.Color(GROUND.seabedShallow);
  const deep = new THREE.Color(GROUND.seabedDeep);
  const c = new THREE.Color();
  for (let j = 0; j < g.height; j++) {
    await breathe();
    for (let i = 0; i < g.width; i++) {
      const k = j * g.width + i;
      const h = g.h[k];
      if (made) {
        image.data[k * 4 + 2] =
          255 * (1 - THREE.MathUtils.smoothstep(h, 0.7, GROUND.shoreTop));
        image.data[k * 4 + 3] = 255;
        continue;
      }
      if (h < 0) {
        c.copy(shallow).lerp(deep, Math.min(1, -h / 7));
      } else {
        const il = Math.max(0, i - 1);
        const ir = Math.min(g.width - 1, i + 1);
        const ju = Math.max(0, j - 1);
        const jd = Math.min(g.height - 1, j + 1);
        const slope = Math.hypot(
          (g.h[j * g.width + ir] - g.h[j * g.width + il]) / (2 * g.cell),
          (g.h[jd * g.width + i] - g.h[ju * g.width + i]) / (2 * g.cell),
        );
        c.copy(grass).lerp(
          rock,
          THREE.MathUtils.smoothstep(slope, 0.45, GROUND.rockSlope),
        );
        c.lerp(
          tideline,
          1 - THREE.MathUtils.smoothstep(h, 0.5, GROUND.shoreTop),
        );
      }
      // The canvas is sRGB and so are the colours as written.
      const hex = c.getHex(THREE.SRGBColorSpace);
      image.data[k * 4] = hex >> 16;
      image.data[k * 4 + 1] = (hex >> 8) & 255;
      image.data[k * 4 + 2] = hex & 255;
      image.data[k * 4 + 3] = 255;
    }
  }
  bctx.putImageData(image, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  // A post sits at the middle of its pixel, so the picture is drawn half a
  // pixel wide of the sheet on every side to line the two up.
  ctx.drawImage(
    base,
    -0.5 * (size / (g.width - 1)),
    -0.5 * (size / (g.height - 1)),
    size * (g.width / (g.width - 1)),
    size * (g.height / (g.height - 1)),
  );
  base.width = base.height = 0;

  // ---- coat two: the fields ----------------------------------------------
  if (!made) {
    await paintFields(ctx, map, size);
  }

  const fill = (ring: ReadonlyArray<readonly [number, number]>): void => {
    ctx.beginPath();
    ring.forEach(([x, z], k) =>
      k ? ctx.lineTo(px(x), pz(z)) : ctx.moveTo(px(x), pz(z)),
    );
    ctx.fill();
  };
  const green = AREA_PAINT.find(([kind]) => kind === "garden");
  const lawn = made ? "#000000" : (green?.[1] ?? "#6f9f4a");
  // The tennis club's grass is kept mown, whatever the field round it is.
  ctx.fillStyle = lawn;
  fill(TENNIS_CLUB.grounds);

  // ---- coat three: what the map has outlines for --------------------------
  const {areas} = map;
  // Only the tennis club's courts have been built, with lines and nets. One in
  // somebody's garden would be a blue puddle with nothing on it: it is grass.
  const [clubX, clubZ] = TENNIS_CLUB.middle;
  const isKind = (i: number, kind: AreaKind): boolean => {
    const is = AREA_KINDS[areas.meta.kind[i]];
    const k = areas.starts[i] * 2;
    const bare =
      is === "court" &&
      Math.hypot(areas.coords[k] - clubX, areas.coords[k + 1] - clubZ) >
        TENNIS_CLUB.reach;
    return (bare ? "pitch" : is) === kind;
  };
  const trace = (i: number): void => {
    const start = areas.starts[i];
    ctx.beginPath();
    for (let k = 0; k < areas.counts[i]; k++) {
      const x = px(areas.coords[(start + k) * 2]);
      const z = pz(areas.coords[(start + k) * 2 + 1]);
      if (k === 0) {
        ctx.moveTo(x, z);
      } else {
        ctx.lineTo(x, z);
      }
    }
    ctx.closePath();
  };
  for (const [kind, colour, alpha] of AREA_PAINT) {
    await breathe();
    ctx.fillStyle = made ? (AREA_MADE[kind] ?? "#000000") : colour;
    ctx.globalAlpha = made && kind in AREA_MADE ? 1 : alpha;
    for (let i = 0; i < areas.count; i++) {
      if (isKind(i, kind)) {
        trace(i);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;

  // Hard ground round every building: drawn as the building's outline with a
  // very fat pen, so that where buildings crowd together it runs into one
  // paved yard, and where they stand apart each gets a path round it.
  const {buildings} = map;
  // Half tarmac and half concrete is neither: the shader lays one in patches
  // on the other, which is what a yard is.
  ctx.strokeStyle = made ? "#74ff00" : GROUND.yardColor;
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineJoin = "round";
  for (let i = 0; i < buildings.count; i++) {
    await breathe();
    const start = buildings.starts[i];
    const town = townness(
      buildings.coords[start * 2],
      buildings.coords[start * 2 + 1],
    );
    ctx.lineWidth =
      2 *
      sx *
      THREE.MathUtils.lerp(GROUND.yardReach[1], GROUND.yardReach[0], town);
    ctx.globalAlpha = THREE.MathUtils.lerp(
      GROUND.yardAlpha[1],
      GROUND.yardAlpha[0],
      town,
    );
    ctx.beginPath();
    for (let k = 0; k < buildings.counts[i]; k++) {
      const x = px(buildings.coords[(start + k) * 2]);
      const z = pz(buildings.coords[(start + k) * 2 + 1]);
      if (k === 0) {
        ctx.moveTo(x, z);
      } else {
        ctx.lineTo(x, z);
      }
    }
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // A green in the middle of town is a green still.
  ctx.globalCompositeOperation = "source-over";
  for (const [kind, colour] of AREA_PAINT) {
    if (!GREENS.has(kind)) {
      continue;
    }
    ctx.fillStyle = made ? (AREA_MADE[kind] ?? "#000000") : colour;
    for (let i = 0; i < areas.count; i++) {
      if (isKind(i, kind)) {
        trace(i);
        ctx.fill();
      }
    }
  }

  if (made) {
    // Too faint to be anything but grass, but nothing long grows there: it
    // came up through the chippings on the graves.
    ctx.fillStyle = "#00004f";
    fill(SAINT_ELTINS.graves.within);
    fill(REMEMBRANCE.yard);
    // That went over its paths, which are as hard as they ever were.
    ctx.strokeStyle = ctx.fillStyle = AREA_MADE.tarmac ?? "#000000";
    for (let i = 0; i < areas.count; i++) {
      const k = areas.starts[i] * 2;
      if (
        isKind(i, "tarmac") &&
        inSaintEltins(areas.coords[k], areas.coords[k + 1])
      ) {
        trace(i);
        ctx.fill();
      }
    }
    const {line, wide} = SAINT_ELTINS.footway;
    ctx.lineWidth = wide * sx;
    ctx.beginPath();
    for (const [x, z] of line) {
      ctx.lineTo(px(x), pz(z));
    }
    ctx.stroke();
    // Nor on the gravel at the gate of the garden.
    const {from, to, wide: across} = REMEMBRANCE.drive;
    ctx.lineWidth = across * sx;
    ctx.beginPath();
    ctx.moveTo(px(from[0]), pz(from[1]));
    ctx.lineTo(px(to[0]), pz(to[1]));
    ctx.stroke();
  }

  // And the ways to the front doors: paving right across, where the house
  // stands on the street; a drive or a path where it has a garden.
  ctx.lineCap = "butt";
  const {doors, walls} = waysIn(map);
  ctx.strokeStyle = ctx.fillStyle = made ? "#30ff00" : PATHS.colour;
  for (const {door, road, along, half} of walls) {
    if (townness(door[0], door[1]) < 0.2) {
      continue;
    }
    // Out past the ends of the wall, to meet next door's.
    const u = along[0] * (half + 0.8);
    const v = along[1] * (half + 0.8);
    ctx.beginPath();
    ctx.moveTo(px(door[0] - u), pz(door[1] - v));
    ctx.lineTo(px(door[0] + u), pz(door[1] + v));
    ctx.lineTo(px(road[0] + u), pz(road[1] + v));
    ctx.lineTo(px(road[0] - u), pz(road[1] - v));
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = made ? "#b4ff00" : PATHS.colour;
  ctx.lineJoin = "round";
  for (const way of doors) {
    const [dx, dz] = way.door;
    if (
      PATHS.none.some(
        ([x0, z0, x1, z1]) => dx > x0 && dx < x1 && dz > z0 && dz < z1,
      )
    ) {
      continue;
    }
    if (way.gap < 0.3 || way.through) {
      continue;
    }
    if (way.gap < PATHS.pavedTo && townness(dx, dz) >= 0.2) {
      continue;
    }
    ctx.lineWidth = sx * (way.gap > PATHS.driveFrom ? PATHS.drive : PATHS.path);
    // To one side of the door, where a car would stand clear of it.
    const off = way.via ? 0 : Math.min(way.half * 0.5, 2.4);
    const u = way.along[0] * off;
    const v = way.along[1] * off;
    ctx.beginPath();
    ctx.moveTo(px(dx + u), pz(dz + v));
    if (way.via) {
      ctx.lineTo(px(way.via[0]), pz(way.via[1]));
    }
    ctx.lineTo(px(way.road[0] + u), pz(way.road[1] + v));
    ctx.stroke();
  }

  // And the quays, over everything, in slabs from the water's edge.
  ctx.strokeStyle = made ? "#30ff00" : GROUND.yardColor;
  ctx.lineCap = "round";
  for (const [ax, az, bx, bz, deep] of shore.hard) {
    ctx.lineWidth = deep * 2 * sx;
    ctx.beginPath();
    ctx.moveTo(px(ax), pz(az));
    ctx.lineTo(px(bx), pz(bz));
    ctx.stroke();
  }

  // But for two lawns that are nearly all edge.
  ctx.fillStyle = lawn;
  SCILLY.lawns.forEach(fill);
  // And the courts are hard, so that no grass comes up through them.
  if (made) {
    ctx.fillStyle = "#30ff00";
    penCorners().forEach(fill);
    trackShape().forEach(fill);
  }

  if (made) {
    return canvas;
  }
  // Grain, so that a field is not one flat colour when you stand in it.
  const grain = document.createElement("canvas");
  grain.width = 256;
  grain.height = 256;
  const gctx = grain.getContext("2d");
  if (gctx) {
    const noise = gctx.createImageData(256, 256);
    const random = rng(7);
    for (let i = 0; i < 256 * 256; i++) {
      const v = Math.round(random() * 255);
      noise.data[i * 4] = v;
      noise.data[i * 4 + 1] = v;
      noise.data[i * 4 + 2] = v;
      noise.data[i * 4 + 3] = 255;
    }
    gctx.putImageData(noise, 0, 0);
    const pattern = ctx.createPattern(grain, "repeat");
    if (pattern) {
      ctx.globalCompositeOperation = "soft-light";
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, size, size);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    }
  }
  grain.width = grain.height = 0;
  return canvas;
}

/**
 * The patchwork.
 *
 * The map has the hedges but not the fields between them, so the fields are
 * found the way a child would colour them in: draw every hedge, wall, road
 * and stream as a line, then flood each enclosed patch with a colour of its
 * own. A patch that leaks out through a gap in the hedges grows too big to
 * be a field and is left the plain green it already was.
 */
async function paintFields(
  ctx: CanvasRenderingContext2D,
  map: MapData,
  size: number,
): Promise<void> {
  const g = map.ground;
  /** Metres to a pixel of the working picture: fine enough that a hedge is a
   *  solid line, coarse enough to flood in a blink. */
  const cell = 4;
  const w = Math.round(((g.width - 1) * g.cell) / cell);
  const h = Math.round(((g.height - 1) * g.cell) / cell);
  const work = document.createElement("canvas");
  work.width = w;
  work.height = h;
  const wctx = work.getContext("2d", {willReadFrequently: true});
  if (!wctx) {
    return;
  }
  wctx.fillStyle = "#000";
  wctx.fillRect(0, 0, w, h);
  wctx.strokeStyle = "#fff";
  wctx.lineCap = "round";
  wctx.lineJoin = "round";
  const stroke = (
    shapes: MapData["roads"],
    width: number,
    keep: (i: number) => boolean,
  ): void => {
    wctx.lineWidth = width;
    wctx.beginPath();
    for (let i = 0; i < shapes.count; i++) {
      if (!keep(i)) {
        continue;
      }
      const start = shapes.starts[i];
      for (let k = 0; k < shapes.counts[i]; k++) {
        const x = (shapes.coords[(start + k) * 2] - g.x0) / cell;
        const z = (shapes.coords[(start + k) * 2 + 1] - g.z0) / cell;
        if (k === 0) {
          wctx.moveTo(x, z);
        } else {
          wctx.lineTo(x, z);
        }
      }
    }
    wctx.stroke();
  };
  // Three pixels: two can still leave a diagonal gap once antialiased.
  stroke(map.roads, 3, () => true);
  stroke(map.lines, 3, i => map.lines.meta.kind[i] !== LINE.fence);

  await breathe();
  const pixels = wctx.getImageData(0, 0, w, h).data;
  // 0 open, 1 a line or the sea, 2 already coloured or given up on.
  const state = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      const gi = Math.min(g.width - 1, Math.round((i * cell) / g.cell));
      const gj = Math.min(g.height - 1, Math.round((j * cell) / g.cell));
      if (pixels[k * 4] > 60 || g.h[gj * g.width + gi] < GROUND.shoreTop) {
        state[k] = 1;
      }
    }
  }
  letGo(pixels);
  await breathe();
  // Housing and woods are not fields, whatever encloses them.
  const mask = document.createElement("canvas");
  mask.width = w;
  mask.height = h;
  const mctx = mask.getContext("2d", {willReadFrequently: true});
  if (mctx) {
    mctx.fillStyle = "#fff";
    const skip = new Set<number>(
      (
        [
          "residential",
          "wood",
          "scrub",
          "commercial",
          "school",
          "farmyard",
          "beach",
          "cemetery",
          "parking",
          "pitch",
          "track",
          "court",
          "yard",
          "tarmac",
          "garden",
          "golf",
        ] as Array<AreaKind>
      ).map(k => AREA_KINDS.indexOf(k)),
    );
    for (let i = 0; i < map.areas.count; i++) {
      if (!skip.has(map.areas.meta.kind[i])) {
        continue;
      }
      const start = map.areas.starts[i];
      mctx.beginPath();
      for (let k = 0; k < map.areas.counts[i]; k++) {
        const x = (map.areas.coords[(start + k) * 2] - g.x0) / cell;
        const z = (map.areas.coords[(start + k) * 2 + 1] - g.z0) / cell;
        if (k === 0) {
          mctx.moveTo(x, z);
        } else {
          mctx.lineTo(x, z);
        }
      }
      mctx.fill();
    }
    const m = mctx.getImageData(0, 0, w, h).data;
    for (let k = 0; k < w * h; k++) {
      if (m[k * 4] > 60) {
        state[k] = 1;
      }
    }
    letGo(m);
  }

  /** Bigger than this, in pixels, and it is not a field but the gaps between
   *  several: 12 hectares, where a big field hereabouts is four or five. */
  const tooBig = 120000 / (cell * cell);
  /** Smaller than this and it is a verge or a garden. */
  const tooSmall = 1500 / (cell * cell);
  const out = wctx.createImageData(w, h);
  const random = rng(1601);
  const stack: Array<number> = [];
  const patch: Array<number> = [];
  const tint = new THREE.Color();
  for (let seed = 0; seed < w * h; seed++) {
    if (state[seed] !== 0) {
      continue;
    }
    await breathe();
    patch.length = 0;
    stack.push(seed);
    state[seed] = 2;
    while (stack.length) {
      const k = stack.pop() as number;
      patch.push(k);
      const x = k % w;
      if (x > 0 && state[k - 1] === 0) {
        state[k - 1] = 2;
        stack.push(k - 1);
      }
      if (x < w - 1 && state[k + 1] === 0) {
        state[k + 1] = 2;
        stack.push(k + 1);
      }
      if (k >= w && state[k - w] === 0) {
        state[k - w] = 2;
        stack.push(k - w);
      }
      if (k < w * (h - 1) && state[k + w] === 0) {
        state[k + w] = 2;
        stack.push(k + w);
      }
    }
    if (patch.length > tooBig || patch.length < tooSmall) {
      continue;
    }
    tint.set(FIELD_TINTS[Math.floor(random() * FIELD_TINTS.length)]);
    const hex = tint.getHex(THREE.SRGBColorSpace);
    for (const k of patch) {
      out.data[k * 4] = hex >> 16;
      out.data[k * 4 + 1] = (hex >> 8) & 255;
      out.data[k * 4 + 2] = hex & 255;
      out.data[k * 4 + 3] = 255;
    }
  }
  wctx.putImageData(out, 0, 0);
  letGo(out.data, state);
  ctx.globalAlpha = 0.85;
  ctx.drawImage(work, 0, 0, size, size);
  ctx.globalAlpha = 1;
  // Not left for the browser to get round to.
  work.width = work.height = mask.width = mask.height = 0;
}
