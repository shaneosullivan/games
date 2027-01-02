// How a corner of the town is told to the graphics card in twenty bytes and
// not thirty-two. There are eight million of them, and that is a hundred
// megabytes, which on an iPad is the difference between a game and a page that
// has been closed.
//
// - Where it is, in two bytes each way: counted in steps of a few millimetres
//   from the middle of its own square of ground. The square's mesh is moved and
//   stretched to put it back, so no shader has to know.
// - Which way it leans, in the two bytes that are left over from that.
// - Its texture coordinates in two bytes each, once the layer is taken out.
// - The layer, where a colour says how clear it is, which nothing here is. That
//   number also says whether any of this was done.
//
// `MeshBuilder` packs them and `dress()` unpacks them.

/** In place of a layer: nothing of this corner is packed. */
export const STAYS = 255;
/** And: all of it is but its texture coordinates, which are as they were. */
export const MEASURED = 254;

/** Steps to one repeat of the picture, along it and up it. Up it there are 64
 *  repeats to a layer and no more, which at 1024 is just what fits. */
export const UV_STEPS = {across: 512, up: 1024};

/** Steps to a metre that a square may be counted in, the finest that fits. Two
 *  squares side by side are mostly in the same, or else the ends of one meet
 *  the other to within half a step. */
const STEPS = [1024, 768, 512, 384, 256, 192, 128];

/** How many to a metre for something this long, or null if it is too long. */
export function stepsFor(metres: number): number | null {
  // One to spare at each end, for the middle being put on the grid as well.
  return STEPS.find(n => metres * n <= 65532) ?? null;
}

/** A direction in two bytes: folded flat as an octahedron is, with straight up
 *  in the middle, as that is what there is most of and it comes out exact. */
export function leaning(x: number, y: number, z: number): number {
  const all = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let a = x / all;
  let b = z / all;
  if (y < 0) {
    const c = a;
    a = (1 - Math.abs(b)) * (c < 0 ? -1 : 1);
    b = (1 - Math.abs(c)) * (b < 0 ? -1 : 1);
  }
  return Math.round(a * 127) * 256 + Math.round(b * 127);
}

/** And back again. */
export const LEANING_GLSL = /* glsl */ `
vec3 leaning(float both) {
  float a = floor(both / 256.0 + 0.5);
  vec2 f = vec2(a, both - a * 256.0) / 127.0;
  vec3 n = vec3(f.x, 1.0 - abs(f.x) - abs(f.y), f.y);
  float under = max(-n.y, 0.0);
  n.x += n.x < 0.0 ? under : -under;
  n.z += n.z < 0.0 ? under : -under;
  return normalize(n);
}
`;

export const PACKED_PARS = /* glsl */ `
attribute vec4 place;
// three only hands on the colour if the material is coloured by it.
#if defined( USE_COLOR_ALPHA )
  #define MAY_BE_PACKED
#elif !defined( USE_COLOR )
  attribute vec4 color;
  #define MAY_BE_PACKED
#endif
float packedAs = 255.0;
${LEANING_GLSL}`;

/** Straight after three has looked up the way it leans. That is about to be
 *  divided by however much the mesh is stretched, so it is stretched first. */
export const PACKED = /* glsl */ `
#ifdef MAY_BE_PACKED
  packedAs = floor(color.a * 255.0 + 0.5);
  if (packedAs < ${STAYS}.0) {
    objectNormal = leaning(place.w) * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
  }
#endif
`;
