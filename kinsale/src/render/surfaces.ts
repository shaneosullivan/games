import * as THREE from "three";
import {NOISE_GLSL} from "./noise";

// What everything in the town is made of.
//
// Two stacks of pictures, one layer to a material. The first holds each
// material's colour — mostly pale grey, to be stained whatever colour was
// seen from the street — with a mask of where there is glass. The second is
// its relief: which way the surface leans at every point, how rough it is,
// and how deep in a joint or a corner. The relief is what the light catches,
// and is the difference between a stone wall and a drawing of one.
//
// They are worked out on the graphics card when the game starts, from noise
// and arithmetic. Nothing in them comes from a photograph, there is nothing
// to download, and they can be made at any size.

export const LAYER = {
  /** Flat white: frames, boards, anything that is only its colour. */
  plain: 0,
  render: 1,
  pebbledash: 2,
  stone: 3,
  brick: 4,
  /** Slates, on a roof or hung on a wall. */
  slate: 5,
  /** Boards laid across: a garage door, a shed. */
  boards: 6,
  glass: 7,
  /** A sash window, two panes over two. */
  sash: 8,
  /** A sash window of small panes, six over six. */
  georgian: 9,
  /** A modern window: one upright, one top light. */
  casement: 10,
  door: 11,
  shopGlass: 12,
  /** A pointed church window in its stone. */
  lancet: 13,
  /** A round-headed window. */
  arched: 14,
  /** Nothing there: the dark inside an empty window or an archway. */
  hole: 15,
  /** Wrinkly tin: sheds and barns. */
  corrugated: 16,
  /** Dressed stone in big regular blocks. */
  ashlar: 17,
  tarmac: 18,
  /** Pavement flags. */
  flags: 19,
  concrete: 20,
  /** Small stone setts, for the pedestrian streets. */
  setts: 21,
  grass: 22,
  gravel: 23,
  sand: 24,
  rock: 25,
  /** Felt or lead on a flat roof. */
  felt: 26,
  /** The outside of a clipped hedge. */
  foliage: 27,
  bark: 28,
  planks: 29,
  /** A door with a glazed top half. */
  doorGlazed: 30,
  /** Not a material: blotches, streaks and grain, for weathering others. */
  noise: 31,
  /** Thin flat stones laid dry-looking, a hand high at the most. */
  stacked: 32,
  /** Ribbed steel sheets with a coat of paint on them: a business park. */
  cladding: 33,
} as const;
const LAYERS = 34;

/** Metres of surface that one repeat of each covers. */
export const TILE: Record<number, number> = {
  [LAYER.plain]: 4,
  [LAYER.render]: 4,
  [LAYER.pebbledash]: 2,
  [LAYER.stone]: 3.2,
  [LAYER.brick]: 1.8,
  [LAYER.stacked]: 2.6,
  [LAYER.slate]: 3,
  [LAYER.boards]: 2,
  [LAYER.corrugated]: 2.4,
  [LAYER.cladding]: 2.4,
  [LAYER.ashlar]: 3.6,
  [LAYER.tarmac]: 3,
  [LAYER.flags]: 3,
  [LAYER.concrete]: 4,
  [LAYER.setts]: 2,
  [LAYER.grass]: 3,
  [LAYER.gravel]: 2,
  [LAYER.sand]: 4,
  [LAYER.rock]: 8,
  [LAYER.felt]: 4,
  [LAYER.foliage]: 2.2,
  [LAYER.bark]: 1.5,
  [LAYER.planks]: 2,
};

// One material to a program, by `LAYER`. With all of them in the one, a Galaxy
// A32 (Mali-G52) ran out of memory: its driver writes every one of them out in
// full, five times over for the relief, and that was three gigabytes.
const FRAGMENT = /* glsl */ `
precision highp float;
precision highp int;
in vec2 at;
out vec4 result;
uniform int relief;
uniform float metres;
uniform float pixel;
${NOISE_GLSL}

struct Surf {
  vec3 c;    // colour
  float h;   // height, metres
  float r;   // roughness
  float a;   // mask: 1 glass, 0.5 brass
  float ao;  // 1 open, 0 shut in
};

float box(vec2 p, vec2 lo, vec2 hi, float soft) {
  vec2 d = min(p - lo, hi - p);
  return smoothstep(0.0, soft, min(d.x, d.y));
}

// Courses of blocks. xy: distance in metres to the block's edge across and
// up; z: which block. "stagger" is how far each course is set along.
vec3 courses(vec2 uv, int rows, int across, float stagger, int seed, float vary) {
  float y = uv.y * float(rows);
  int row = int(floor(y));
  float x = uv.x * float(across) + stagger * float(row % 2);
  // Every joint is nudged a little, so blocks are not all of a length.
  float i = floor(x);
  float j0 = (hash3(wrapCell(ivec2(int(i), row), ivec2(across, rows)), seed).x - 0.5) * vary;
  float j1 = (hash3(wrapCell(ivec2(int(i) + 1, row), ivec2(across, rows)), seed).x - 0.5) * vary;
  float f = fract(x);
  if (f < j0) { i -= 1.0; j1 = j0; j0 = (hash3(wrapCell(ivec2(int(i), row), ivec2(across, rows)), seed).x - 0.5) * vary; f += 1.0; }
  else if (f > 1.0 + j1) { i += 1.0; j0 = j1; j1 = (hash3(wrapCell(ivec2(int(i) + 1, row), ivec2(across, rows)), seed).x - 0.5) * vary; f -= 1.0; }
  float ex = min(f - j0, 1.0 + j1 - f) / float(across) * metres;
  float ey = min(fract(y), 1.0 - fract(y)) / float(rows) * metres;
  ivec2 id = wrapCell(ivec2(int(i), row), ivec2(across, rows));
  return vec3(ex, ey, float(id.x + id.y * 131));
}

// A bar of a window, moulded: 1 along its middle, falling away each side.
float bar(float x, float middle, float halfWidth) {
  return smoothstep(halfWidth, halfWidth * 0.35, abs(x - middle));
}

// Timber windows. "frame" is how wide the outer frame is, as a share.
Surf window(vec2 uv, int cols, int rows, float barW, bool sashes) {
  Surf s;
  vec2 frame = vec2(0.075, 0.05);
  vec2 d = min(uv, 1.0 - uv) / frame;
  float edge = min(d.x, d.y);
  float wood = smoothstep(1.0, 0.86, edge);
  float h = wood * 0.03;
  h += smoothstep(0.55, 0.45, edge) * 0.012;
  vec2 inner = (uv - frame) / (1.0 - 2.0 * frame);
  for (int i = 1; i < cols; i++) {
    float b = bar(inner.x, float(i) / float(cols), barW);
    wood = max(wood, step(0.01, b)); h = max(h, b * 0.022);
  }
  for (int j = 1; j < rows; j++) {
    bool meeting = sashes && j * 2 == rows;
    float b = bar(inner.y, float(j) / float(rows), meeting ? barW * 1.7 : barW * 0.7);
    wood = max(wood, step(0.01, b)); h = max(h, b * (meeting ? 0.03 : 0.022));
  }
  // The top sash hangs outside the bottom one.
  if (sashes) { h += step(inner.y, 0.5) * 0.02 * step(1.0, edge); }
  float grain = fbm(uv, ivec2(6, 90), 3, 41);
  s.c = vec3(0.93 + grain * 0.07);
  s.h = h;
  s.r = mix(0.05, 0.42, wood);
  s.a = 1.0 - step(0.5, wood);
  // The frame shades the glass in its corners.
  s.ao = mix(smoothstep(0.9, 1.9, edge) * 0.5 + 0.5, 1.0, wood);
  return s;
}

Surf door(vec2 uv, bool glazed) {
  Surf s;
  float grain = fbm(uv, ivec2(40, 4), 4, 51);
  s.c = vec3(0.92 + 0.08 * grain);
  s.h = 0.03;
  s.r = 0.38;
  s.a = 0.0;
  s.ao = 1.0;
  float outer = box(uv, vec2(0.02, 0.012), vec2(0.98, 0.995), 0.01);
  s.h *= outer;
  s.ao = 0.4 + 0.6 * outer;
  for (int col = 0; col < 2; col++) {
    float x0 = col == 0 ? 0.12 : 0.55;
    for (int row = 0; row < 3; row++) {
      float y0 = row == 0 ? 0.07 : row == 1 ? 0.3 : 0.66;
      float y1 = row == 0 ? 0.25 : row == 1 ? 0.55 : 0.93;
      if (glazed && row < 2) { continue; }
      float sunk = box(uv, vec2(x0, y0), vec2(x0 + 0.33, y1), 0.018);
      float field = box(uv, vec2(x0 + 0.05, y0 + 0.025), vec2(x0 + 0.28, y1 - 0.025), 0.03);
      s.h += -0.014 * sunk + 0.011 * field;
      s.ao *= 1.0 - 0.35 * sunk * (1.0 - field);
    }
  }
  if (glazed) {
    float g = box(uv, vec2(0.13, 0.08), vec2(0.87, 0.54), 0.012);
    s.h -= 0.016 * g;
    s.a = step(0.6, g);
    s.r = mix(s.r, 0.05, s.a);
  }
  // Brass: a letter plate, a knob, and a knocker where there is room.
  float plate = box(uv, vec2(0.36, 0.585), vec2(0.64, 0.622), 0.006);
  float knob = smoothstep(0.036, 0.026, length((uv - vec2(0.91, 0.6)) * vec2(1.0, 2.05)));
  float knock = glazed ? 0.0 : smoothstep(0.05, 0.035, abs(length((uv - vec2(0.5, 0.3)) * vec2(1.0, 2.05)) - 0.045) * 2.0 + 0.01);
  float brass = max(plate, max(knob, knock * 0.0));
  if (brass > 0.4) { s.a = 0.5; s.h = 0.045 * brass; s.r = 0.25; s.c = vec3(1.0); }
  return s;
}

Surf surface(vec2 uv) {
  Surf s;
  s.c = vec3(1.0); s.h = 0.0; s.r = 0.6; s.a = 0.0; s.ao = 1.0;
#if LAYER == ${LAYER.plain}
  {
    s.c = vec3(0.96 + 0.04 * fbm(uv, ivec2(16), 4, 1));
    s.r = 0.55;
  }
#elif LAYER == ${LAYER.render}
  {
    // Sand and cement, floated by hand and painted: broad unevenness from
    // the float, and a fine grit.
    float broad = fbm(uv, ivec2(5), 4, 3);
    float grit = fbm(uv, ivec2(150), 3, 4);
    s.h = broad * 0.012 + grit * 0.0035;
    s.c = vec3(0.9 + 0.08 * broad + 0.05 * grit);
    s.r = 0.86;
    // Hairline cracks, here and there.
    float crack = cells(uv + fbm(uv, ivec2(8), 3, 9) * 0.06, ivec2(4, 3), 1.0, 5).x;
    float where = smoothstep(0.55, 0.75, fbm(uv, ivec2(3), 2, 8));
    float line = smoothstep(0.006, 0.0, crack) * where;
    s.h -= line * 0.002; s.c *= 1.0 - 0.22 * line;
  }
#elif LAYER == ${LAYER.pebbledash}
  {
    vec4 c = cells(uv, ivec2(105), 0.9, 7);
    float stone = smoothstep(0.0, 0.32, c.x);
    vec3 r = hash3(ivec2(c.zw), 71);
    s.h = stone * (0.003 + 0.005 * r.x);
    s.c = vec3(0.72 + 0.26 * r.y * stone + 0.06 * stone);
    s.r = 0.93;
    s.ao = 0.55 + 0.45 * stone;
  }
#elif LAYER == ${LAYER.stone}
  {
    // Rubble: whatever came out of the quarry, roughly in courses.
    vec2 w = uv + (vec2(fbm(uv, ivec2(9), 3, 21), fbm(uv, ivec2(9), 3, 22)) - 0.5) * 0.022;
    vec4 c = cells(w, ivec2(8, 15), 0.82, 23);
    vec3 r = hash3(ivec2(c.zw), 24);
    float stone = smoothstep(0.03, 0.17, c.x);
    float face = fbm(uv, ivec2(26), 5, 25);
    s.h = stone * (0.022 + 0.02 * r.x) + face * 0.016 * stone + (1.0 - stone) * fbm(uv, ivec2(80), 2, 26) * 0.004;
    vec3 tint = mix(vec3(0.92, 0.95, 1.0), vec3(1.0, 0.92, 0.8), r.z);
    s.c = mix(vec3(0.74, 0.72, 0.67), tint * (0.6 + 0.4 * r.y) * (0.75 + 0.42 * face), stone);
    s.r = 0.9;
    s.ao = 0.45 + 0.55 * smoothstep(0.0, 0.22, c.x);
  }
#elif LAYER == ${LAYER.stacked}
  {
    // Two sizes of course, the thick ones here and there among the thin.
    float thick = step(0.62, fbm(vec2(0.5, floor(uv.y * 16.0) / 16.0), ivec2(16), 1, 97));
    vec3 b = thick > 0.5 ? courses(uv, 16, 6, 0.37, 95, 0.7) : courses(uv, 32, 8, 0.41, 96, 0.8);
    float e = min(b.x * 0.7, b.y);
    float block = smoothstep(0.001, 0.013, e);
    vec3 r = hash3(ivec2(int(b.z), 9), 98);
    float face = fbm(uv, ivec2(60, 90), 4, 99);
    s.h = block * (0.008 + 0.03 * r.x) + face * 0.008;
    s.c = mix(vec3(0.3), mix(vec3(0.9, 0.95, 1.0), vec3(1.0, 0.94, 0.84), r.z) * (0.62 + 0.45 * r.y) * (0.8 + 0.3 * face), block);
    s.r = 0.88; s.ao = 0.4 + 0.6 * block;
  }
#elif LAYER == ${LAYER.brick}
  {
    vec3 b = courses(uv, 24, 8, 0.5, 13, 0.0);
    float e = min(b.x, b.y);
    float brick = smoothstep(0.004, 0.009, e);
    vec3 r = hash3(ivec2(int(b.z), 3), 14);
    float face = fbm(uv, ivec2(48), 4, 15);
    s.h = brick * (0.008 + 0.002 * r.x) + face * 0.0025;
    s.c = mix(vec3(0.98, 0.96, 0.92), vec3(0.74 + 0.3 * r.y) * (0.82 + 0.3 * face), brick);
    s.r = 0.88;
    s.ao = 0.6 + 0.4 * brick;
  }
#elif LAYER == ${LAYER.slate}
  {
    // Each course laps over the one below: a wedge, thickest at its foot.
    vec3 b = courses(uv, 14, 12, 0.5, 17, 0.06);
    float y = fract(uv.y * 14.0);
    vec3 r = hash3(ivec2(int(b.z), 5), 18);
    float foot = 0.955 + (r.x - 0.5) * 0.05;
    float slate = smoothstep(0.0015, 0.004, b.x) * step(y, foot);
    float riven = fbm(uv, ivec2(30, 44), 4, 19);
    s.h = slate * (0.004 + y * 0.011 + r.y * 0.003 + riven * 0.0035);
    s.c = vec3(0.66 + 0.34 * r.z) * (0.84 + 0.26 * riven) * mix(0.35, 1.0, slate);
    s.c *= mix(vec3(1.0), mix(vec3(0.93, 0.98, 1.06), vec3(1.05, 1.0, 0.92), r.x), 0.8);
    s.r = 0.58 + 0.2 * riven;
    s.ao = mix(0.4, 0.72 + 0.28 * smoothstep(0.0, 0.2, y), slate);
  }
#elif LAYER == ${LAYER.boards}
  {
    float y = uv.y * 12.0;
    float f = fract(y);
    float board = smoothstep(0.0, 0.06, f) * smoothstep(1.0, 0.97, f);
    float r = hash3(ivec2(int(floor(y)), 1), 61).x;
    float grain = fbm(uv, ivec2(5, 130), 4, 62 + int(floor(y)));
    s.h = board * (0.006 + f * 0.01) + grain * 0.002;
    s.c = vec3(0.78 + 0.12 * r + 0.14 * grain) * mix(0.45, 1.0, board);
    s.r = 0.7;
    s.ao = 0.5 + 0.5 * board;
  }
#elif LAYER == ${LAYER.planks}
  {
    float y = uv.y * 14.0;
    float f = fract(y);
    float board = smoothstep(0.0, 0.05, f) * smoothstep(1.0, 0.95, f);
    float grain = fbm(uv, ivec2(4, 160), 4, 65 + int(floor(y)));
    float r = hash3(ivec2(int(floor(y)), 1), 66).x;
    s.h = board * 0.012 + grain * 0.003;
    s.c = vec3(0.6 + 0.2 * r + 0.25 * grain) * mix(0.25, 1.0, board);
    s.r = 0.85; s.ao = 0.4 + 0.6 * board;
  }
#elif LAYER == ${LAYER.corrugated}
  {
    float wave = sin(uv.x * 6.28318 * 32.0);
    float sheet = smoothstep(0.0, 0.004, abs(fract(uv.y * 1.0) - 0.5));
    float rust = smoothstep(0.55, 0.8, fbm(uv, ivec2(7, 3), 5, 71));
    s.h = wave * 0.009;
    s.c = mix(vec3(0.95), vec3(0.8, 0.55, 0.4), rust * 0.6) * (0.85 + 0.15 * sheet);
    s.r = 0.45 + 0.4 * rust;
    s.ao = 0.78 + 0.22 * wave;
  }
#elif LAYER == ${LAYER.cladding}
  {
    float f = abs(fract(uv.x * 12.0) - 0.5);
    float rib = smoothstep(0.14, 0.24, f);
    float dirt = fbm(uv, ivec2(9, 2), 4, 73);
    s.h = rib * 0.012;
    s.c = vec3(0.97 - 0.09 * dirt) * mix(0.86, 1.0, rib);
    s.r = 0.5;
    s.ao = 0.75 + 0.25 * rib;
  }
#elif LAYER == ${LAYER.ashlar}
  {
    vec3 b = courses(uv, 9, 5, 0.5, 81, 0.3);
    float e = min(b.x, b.y);
    float block = smoothstep(0.004, 0.022, e);
    vec3 r = hash3(ivec2(int(b.z), 7), 82);
    float face = fbm(uv, ivec2(40), 5, 83);
    s.h = block * (0.014 + 0.005 * r.x) + face * 0.007;
    s.c = mix(vec3(0.62), vec3(0.8 + 0.2 * r.y) * (0.82 + 0.26 * face), block);
    s.r = 0.86; s.ao = 0.55 + 0.45 * block;
  }
#elif LAYER == ${LAYER.tarmac}
  {
    vec4 c = cells(uv, ivec2(170), 0.95, 91);
    vec3 r = hash3(ivec2(c.zw), 92);
    float chip = smoothstep(0.02, 0.3, c.x);
    float wear = fbm(uv, ivec2(4), 4, 93);
    s.h = chip * (0.0015 + 0.0025 * r.x) * (0.6 + 0.7 * wear);
    s.c = vec3(0.62 + 0.42 * r.y * r.y * chip) * (0.82 + 0.34 * wear);
    s.r = 0.93 - 0.1 * wear;
    s.ao = 0.75 + 0.25 * chip;
    float crack = cells(uv + fbm(uv, ivec2(11), 3, 95) * 0.05, ivec2(3), 1.0, 94).x;
    float line = smoothstep(0.007, 0.001, crack) * smoothstep(0.5, 0.65, fbm(uv, ivec2(4), 2, 96));
    s.h -= line * 0.006; s.c *= 1.0 - 0.45 * line;
  }
#elif LAYER == ${LAYER.flags}
  {
    vec3 b = courses(uv, 5, 4, 0.5, 101, 0.0);
    float e = min(b.x, b.y);
    float flag = smoothstep(0.003, 0.01, e);
    vec3 r = hash3(ivec2(int(b.z), 9), 102);
    float face = fbm(uv, ivec2(60), 4, 103);
    float stain = fbm(uv, ivec2(6), 4, 104);
    s.h = flag * (0.008 + 0.0025 * r.x) + face * 0.002;
    s.c = mix(vec3(0.42), vec3(0.8 + 0.16 * r.y) * (0.78 + 0.18 * face + 0.16 * stain), flag);
    s.r = 0.84; s.ao = 0.55 + 0.45 * flag;
  }
#elif LAYER == ${LAYER.concrete}
  {
    float broad = fbm(uv, ivec2(4), 6, 111);
    float pit = smoothstep(0.24, 0.12, fbm(uv, ivec2(120), 2, 112));
    vec2 bay = abs(fract(uv * 1.0) - 0.5);
    float joint = smoothstep(0.003, 0.0, 0.5 - max(bay.x, bay.y));
    s.h = broad * 0.006 - pit * 0.003 - joint * 0.008;
    s.c = vec3(0.68 + 0.4 * broad) * (1.0 - 0.2 * pit) * (1.0 - 0.5 * joint);
    s.r = 0.9; s.ao = 1.0 - 0.4 * max(pit, joint);
  }
#elif LAYER == ${LAYER.setts}
  {
    vec3 b = courses(uv, 18, 11, 0.5, 121, 0.22);
    float e = min(b.x, b.y);
    float sett = smoothstep(0.003, 0.03, e);
    vec3 r = hash3(ivec2(int(b.z), 11), 122);
    float face = fbm(uv, ivec2(70), 3, 123);
    s.h = sett * (0.014 + 0.006 * r.x) + face * 0.003;
    s.c = mix(vec3(0.38, 0.36, 0.33), mix(vec3(0.95, 0.97, 1.0), vec3(1.0, 0.95, 0.88), r.z) * (0.66 + 0.3 * r.y) * (0.85 + 0.25 * face), sett);
    s.r = 0.78; s.ao = 0.4 + 0.6 * sett;
  }
#elif LAYER == ${LAYER.grass}
  {
    float a = fbm(uv + fbm(uv, ivec2(10), 2, 134) * 0.05, ivec2(24, 40), 4, 131);
    float b = fbm(uv, ivec2(90, 60), 3, 132);
    float clump = fbm(uv, ivec2(7), 3, 133);
    float g = a * 0.5 + b * 0.5;
    s.h = g * 0.05 + clump * 0.03;
    s.c = vec3(0.42 + 0.9 * g * (0.7 + 0.5 * clump)) * mix(vec3(1.0), vec3(1.16, 1.0, 0.75), smoothstep(0.5, 0.8, b) * 0.5);
    s.r = 0.95; s.ao = 0.5 + 0.7 * g;
  }
#elif LAYER == ${LAYER.gravel}
  {
    vec4 c = cells(uv, ivec2(62), 0.95, 141);
    vec3 r = hash3(ivec2(c.zw), 142);
    float stone = smoothstep(0.0, 0.3, c.x);
    s.h = stone * (0.008 + 0.012 * r.x);
    s.c = mix(vec3(1.0, 0.95, 0.86), vec3(0.86, 0.9, 0.95), r.z) * (0.5 + 0.5 * r.y) * (0.45 + 0.6 * stone);
    s.r = 0.9; s.ao = 0.35 + 0.65 * stone;
  }
#elif LAYER == ${LAYER.sand}
  {
    float wave = sin((uv.y * 22.0 + fbm(uv, ivec2(4), 3, 151) * 5.0) * 6.28318);
    float grain = hash3(ivec2(uv * 1023.0), 152).x;
    float broad = fbm(uv, ivec2(5), 4, 153);
    s.h = wave * 0.006 * broad + broad * 0.03 + grain * 0.0006;
    s.c = vec3(0.84 + 0.1 * broad + 0.07 * grain);
    s.r = 0.92; s.ao = 0.94 + 0.06 * wave;
  }
#elif LAYER == ${LAYER.rock}
  {
    // Old red sandstone and slate, standing on its edge as it does here.
    vec2 w = uv + (vec2(fbm(uv, ivec2(5), 4, 161), fbm(uv, ivec2(5), 4, 162)) - 0.5) * 0.16;
    float bed = fbm(w, ivec2(3, 26), 5, 163);
    vec4 c = cells(w, ivec2(5, 11), 0.9, 164);
    float block = smoothstep(0.0, 0.12, c.x);
    float fine = fbm(uv, ivec2(48), 4, 165);
    s.h = bed * 0.26 + block * 0.1 + fine * 0.035;
    s.c = mix(vec3(0.92, 0.94, 0.98), vec3(1.0, 0.86, 0.74), hash3(ivec2(c.zw), 166).x * 0.7) * (0.42 + 0.5 * bed + 0.3 * fine) * (0.6 + 0.4 * block);
    s.r = 0.9; s.ao = 0.4 + 0.3 * block + 0.4 * bed;
  }
#elif LAYER == ${LAYER.felt}
  {
    float broad = fbm(uv, ivec2(5), 5, 171);
    float grit = fbm(uv, ivec2(200), 2, 172);
    float lap = smoothstep(0.006, 0.0, abs(fract(uv.x * 4.0) - 0.5) / 4.0);
    s.h = grit * 0.002 + lap * 0.006;
    s.c = vec3(0.66 + 0.36 * broad + 0.1 * grit) * (1.0 - 0.15 * lap);
    s.r = 0.92; s.ao = 1.0;
  }
#elif LAYER == ${LAYER.foliage}
  {
    // Leaves on leaves: three sheets, each covering the one behind.
    float h = 0.0; vec3 col = vec3(0.2); float ao = 0.3;
    for (int k = 0; k < 3; k++) {
      int n = 30 - k * 4;
      vec4 c = cells(uv + float(k) * 0.37, ivec2(n), 1.0, 181 + k);
      vec3 r = hash3(ivec2(c.zw), 185 + k);
      float leaf = smoothstep(0.03, 0.2, c.x) * step(0.35, r.x + float(k == 0));
      float lift = float(k) * 0.012 + leaf * 0.012 * (1.2 - c.y);
      if (leaf > 0.25) { h = lift + 0.01; col = vec3(0.5 + 0.5 * r.y + 0.15 * (0.5 - c.y)) * mix(vec3(0.9, 1.0, 0.85), vec3(1.12, 1.05, 0.7), r.z); ao = 0.45 + 0.27 * float(k); }
    }
    s.h = h; s.c = col; s.ao = ao; s.r = 0.7;
  }
#elif LAYER == ${LAYER.bark}
  {
    float ridge = fbm(uv + vec2(fbm(uv, ivec2(6), 3, 191) * 0.06, 0.0), ivec2(22, 5), 4, 192);
    s.h = ridge * 0.035; s.c = vec3(0.35 + 0.8 * ridge); s.r = 0.95; s.ao = 0.4 + 0.7 * ridge;
  }
#elif LAYER == ${LAYER.glass}
  {
    s.a = 1.0; s.r = 0.05;
    float edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
    if (edge < 0.03) { s.a = 0.0; s.h = 0.02; s.r = 0.4; }
  }
#elif LAYER == ${LAYER.shopGlass}
  {
    s.a = 1.0; s.r = 0.04;
    vec2 d = min(uv, 1.0 - uv);
    float wood = max(step(d.x, 0.022), step(d.y, 0.028));
    wood = max(wood, step(abs(uv.y - 0.2), 0.012));
    if (wood > 0.5) { s.a = 0.0; s.h = 0.03; s.r = 0.4; }
  }
#elif LAYER == ${LAYER.sash}
  {
    s = window(uv, 2, 2, 0.028, true);
  }
#elif LAYER == ${LAYER.georgian}
  {
    s = window(uv, 3, 4, 0.022, true);
  }
#elif LAYER == ${LAYER.casement}
  {
    s = window(uv, 2, 1, 0.045, false);
    float rail = bar(uv.y, 0.3, 0.028) * step(0.5, uv.x);
    if (rail > 0.01) { s.a = 0.0; s.h = max(s.h, rail * 0.028); s.r = 0.4; }
    s.c = vec3(0.97);
  }
#elif LAYER == ${LAYER.door}
  {
    s = door(uv, false);
  }
#elif LAYER == ${LAYER.doorGlazed}
  {
    s = door(uv, true);
  }
#elif LAYER == ${LAYER.lancet} || LAYER == ${LAYER.arched}
  {
    bool pointed = LAYER == ${LAYER.lancet};
    vec2 p = vec2(abs(uv.x - 0.5), uv.y);
    // How far inside the opening, in shares of its width.
    float spring = pointed ? 0.34 : 0.32;
    float inside;
    if (p.y > spring) { inside = 0.4 - p.x; }
    else if (pointed) { inside = 0.8 - length(vec2(p.x + 0.4, (spring - p.y) * 2.4)); }
    else { inside = 0.4 - length(vec2(p.x, (spring - p.y) * 1.3)); }
    inside = min(inside, (0.955 - p.y) * 1.8);
    float dress = smoothstep(-0.075, -0.06, inside);
    vec3 b = courses(uv, 9, 3, 0.5, 201, 0.2);
    float face = fbm(uv, ivec2(24, 40), 4, 202);
    s.c = vec3(0.78 + 0.2 * face) * mix(0.9, 1.12, dress);
    s.h = 0.04 + 0.012 * dress + face * 0.004;
    s.r = 0.86;
    float open = smoothstep(0.0, 0.02, inside);
    s.h -= open * 0.045;
    float lead = min(abs(fract((uv.x + uv.y * 2.2) * 7.0) - 0.5), abs(fract((uv.x - uv.y * 2.2) * 7.0) - 0.5));
    float bars = pointed ? step(0.46, abs(fract(uv.x * 2.0) - 0.0) - 0.0) * 0.0 + step(p.x, 0.022) : max(step(p.x, 0.02), step(abs(uv.y - 0.55), 0.012));
    if (inside > 0.035) {
      s.a = 1.0; s.r = 0.08; s.ao = smoothstep(0.03, 0.12, inside);
      if (bars > 0.5) { s.a = 0.0; s.c = vec3(1.0); s.h += 0.03; s.r = 0.6; s.ao = 1.0; }
      else if (pointed && lead < 0.03) { s.a = 0.0; s.c = vec3(0.2); s.r = 0.6; }
    } else if (inside > 0.0) { s.c = vec3(1.0); s.ao = 0.7; }
  }
#elif LAYER == ${LAYER.hole}
  {
    s.c = vec3(0.02); s.r = 1.0; s.ao = 0.2;
  }
#elif LAYER == ${LAYER.noise}
  {
    // Broad blotches; streaks that run down; fine grain.
    s.c = vec3(fbm(uv, ivec2(4), 6, 211), fbm(uv, ivec2(40, 2), 5, 212), fbm(uv, ivec2(64), 4, 213));
  }
#endif
  return s;
}

void main() {
  Surf s = surface(at);
  if (relief == 0) {
    // Stored as its square root: eight bits a colour is not enough for the
    // darks otherwise. The noise is a measurement, not a colour.
    vec3 c = LAYER == ${LAYER.noise} ? s.c : sqrt(clamp(s.c / 1.2, 0.0, 1.0));
    result = vec4(c, s.a);
    return;
  }
  float hx = surface(at + vec2(pixel, 0.0)).h - surface(at - vec2(pixel, 0.0)).h;
  float hy = surface(at + vec2(0.0, pixel)).h - surface(at - vec2(0.0, pixel)).h;
  vec2 slope = vec2(hx, hy) / (2.0 * pixel * metres);
  // Steeper than this and the light would think the surface faced sideways.
  vec3 n = normalize(vec3(-clamp(slope, -1.6, 1.6), 1.0));
  result = vec4(n.xy * 0.5 + 0.5, s.r, clamp(s.ao, 0.0, 1.0));
}
`;

export interface Surfaces {
  colour: THREE.Texture;
  relief: THREE.Texture;
}

let made: Surfaces | null = null;

/** Paints both stacks. Done once; asking again gives the same ones. */
export function surfaces(
  renderer: THREE.WebGLRenderer,
  size: number,
): Surfaces {
  if (made) {
    return made;
  }
  const triangle = new THREE.BufferGeometry();
  triangle.setAttribute(
    "position",
    new THREE.BufferAttribute(
      new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]),
      3,
    ),
  );
  const camera = new THREE.Camera();
  const [colour, relief] = [0, 1].map(() => {
    const target = new THREE.WebGLArrayRenderTarget(size, size, LAYERS, {
      depthBuffer: false,
    });
    // Set here because the constructor quietly ignores them for a stack.
    const {texture} = target;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    // Three only knows how to shrink an ordinary picture, not a stack of
    // them, so that is done by hand below.
    texture.generateMipmaps = false;
    return target;
  });
  for (let layer = 0; layer < LAYERS; layer++) {
    const material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      defines: {LAYER: layer},
      vertexShader: /* glsl */ `
        in vec3 position;
        out vec2 at;
        void main() {
          at = position.xy * 0.5 + 0.5;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      fragmentShader: FRAGMENT,
      uniforms: {
        relief: {value: 0},
        metres: {value: TILE[layer] ?? 1},
        pixel: {value: 1 / size},
      },
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(triangle, material);
    mesh.frustumCulled = false;
    [colour, relief].forEach((target, k) => {
      material.uniforms.relief.value = k;
      renderer.setRenderTarget(target, layer);
      renderer.render(mesh, camera);
    });
    material.dispose();
  }
  renderer.setRenderTarget(null);
  const gl = renderer.getContext() as WebGL2RenderingContext;
  for (const {texture} of [colour, relief]) {
    const handle = (
      renderer.properties.get(texture) as {__webglTexture: WebGLTexture}
    ).__webglTexture;
    renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, handle);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    renderer.state.unbindTexture();
  }
  made = {colour: colour.texture, relief: relief.texture};
  triangle.dispose();
  return made;
}
