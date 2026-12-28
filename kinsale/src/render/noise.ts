// The noise everything procedural is made of, as shader source.
//
// Whole-number hashing rather than the usual sin() trick: sin() is allowed to
// be a little different on every graphics chip, and a town whose stones move
// between a laptop and a tablet is a hard thing to check.

export const NOISE_GLSL = /* glsl */ `
uvec3 pcg3(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 hash3(ivec2 p, int seed) {
  return vec3(pcg3(uvec3(p.x + 32768, p.y + 32768, seed))) / 4294967295.0;
}
ivec2 wrapCell(ivec2 p, ivec2 period) {
  return ivec2(((p.x % period.x) + period.x) % period.x,
               ((p.y % period.y) + period.y) % period.y);
}
// Smooth noise, 0..1, repeating every "period" cells.
float vnoise(vec2 p, ivec2 period, int seed) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = hash3(wrapCell(i, period), seed).x;
  float b = hash3(wrapCell(i + ivec2(1, 0), period), seed).x;
  float c = hash3(wrapCell(i + ivec2(0, 1), period), seed).x;
  float d = hash3(wrapCell(i + ivec2(1, 1), period), seed).x;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
// Several sizes of it, for a picture that spans 0..1.
float fbm(vec2 uv, ivec2 cells, int octaves, int seed) {
  float sum = 0.0;
  float amp = 0.5;
  float total = 0.0;
  for (int i = 0; i < octaves; i++) {
    sum += amp * vnoise(uv * vec2(cells), cells, seed + i * 17);
    total += amp;
    amp *= 0.5;
    cells *= 2;
  }
  return sum / total;
}
// Cells: x is the distance to the nearest edge between two, y the distance to
// the middle of this one, zw which cell it is.
vec4 cells(vec2 uv, ivec2 n, float jitter, int seed) {
  vec2 p = uv * vec2(n);
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  vec2 toNear = vec2(0.0);
  ivec2 near = ivec2(0);
  float best = 1e9;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 g = ivec2(x, y);
    vec2 o = 0.5 + (hash3(wrapCell(i + g, n), seed).xy - 0.5) * jitter;
    vec2 r = vec2(g) + o - f;
    float d = dot(r, r);
    if (d < best) { best = d; toNear = r; near = g; }
  }
  float edge = 1e9;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    ivec2 g = near + ivec2(x, y);
    vec2 o = 0.5 + (hash3(wrapCell(i + g, n), seed).xy - 0.5) * jitter;
    vec2 r = vec2(g) + o - f;
    if (dot(r - toNear, r - toNear) > 0.0001) {
      edge = min(edge, dot(0.5 * (toNear + r), normalize(r - toNear)));
    }
  }
  return vec4(edge, sqrt(best), vec2(wrapCell(i + near, n)));
}
`;
