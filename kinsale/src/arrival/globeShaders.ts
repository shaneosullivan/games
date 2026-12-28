// What the graphics card is told, for the flight down to Kinsale: see globe.ts.

/** One triangle, big enough to cover the screen. */
export const VERTEX = /* glsl */ `#version 300 es
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const NOISE = /* glsl */ `
float hash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x),
        mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x),
        mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float layers(vec3 p, int n) {
  float sum = 0.0;
  float size = 0.5;
  for (int i = 0; i < n; i++) {
    sum += noise(p) * size;
    p = p.yzx * 2.03 + 17.1;
    size *= 0.5;
  }
  return sum;
}
`;

/** The weather, laid out flat like a map of the world. */
export const CLOUD_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
uniform vec2 size;
out vec4 color;
${NOISE}
void main() {
  vec2 uv = gl_FragCoord.xy / size;
  float lon = uv.x * 6.2831853;
  float lat = (0.5 - uv.y) * 3.1415927;
  vec3 p = vec3(cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat));
  // Pushed about by a slower noise, which is what curls it like weather.
  vec3 q = p * 2.2;
  vec3 push = vec3(layers(q, 4), layers(q + 9.2, 4), layers(q + 21.7, 4)) - 0.47;
  vec3 r = p * vec3(4.2, 4.2, 6.5) + push * 5.0;
  float wisps = layers(r * 1.6 + 3.0, 8);
  float banks = layers(p * 2.6 + push * 2.5 + 40.0, 5);
  // Little over the deserts either side of the equator, more over the seas
  // to the north and south, as it is.
  float wet = 0.5 + 0.5 * cos(lat * 6.0);
  float c = wisps * 0.62 + banks * 0.5 + wet * 0.06;
  color = vec4(vec3(smoothstep(0.55, 0.82, c)), 1.0);
}
`;

/**
 * The Earth, seen from straight above Kinsale, with north at the top.
 *
 * Everything is measured from Kinsale: x east, y north, z up, in Earths. From
 * low down that is what keeps the coast from shaking, as the numbers a graphics
 * card works in are only good to about a metre over the whole Earth.
 */
export const FLIGHT_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
uniform vec2 size;
uniform float lens;
uniform float height;
uniform float radius;
uniform float time;
uniform float lat0;
uniform float lon0;
uniform vec3 sun;
uniform vec3 grey;
uniform float greyness;
uniform float shown[5];
uniform sampler2D clouds;
uniform sampler2D world;
uniform sampler2D europe;
uniform sampler2D britain;
uniform sampler2D munster;
uniform sampler2D coast;
uniform vec4 europeBox;
uniform vec4 britainBox;
uniform vec4 munsterBox;
uniform vec4 coastBox;
out vec4 color;
${NOISE}

vec3 stars(vec3 d) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    float grid = i == 0 ? 90.0 : 190.0;
    vec3 p = d * grid;
    vec3 cell = floor(p);
    float pick = hash(cell + float(i) * 7.0);
    vec3 spot = 0.3 + 0.4 * vec3(hash(cell + 1.3), hash(cell + 2.7), hash(cell + 5.1));
    float far = length(fract(p) - spot);
    float bright = smoothstep(0.90, 1.0, pick);
    vec3 tint = mix(vec3(1.0, 0.86, 0.72), vec3(0.75, 0.86, 1.0), hash(cell + 9.0));
    float wink = 0.85 + 0.15 * sin(time * 2.0 + pick * 900.0);
    c += tint * bright * wink * smoothstep(0.17, 0.0, far) * (i == 0 ? 1.3 : 0.6);
  }
  // The Milky Way.
  float band = exp(-pow(dot(d, normalize(vec3(0.55, 0.75, 0.25))) * 4.5, 2.0));
  c += vec3(0.10, 0.11, 0.16) * band * layers(d * 7.0, 4) * 0.7;
  return c;
}

/** Longitude and latitude to a place in one of the closer pictures. */
vec2 inBox(vec4 box, vec2 where) {
  return vec2((where.x - box.x) * box.z, (box.y - where.y) * box.w);
}
/** Fades out at the edges of a picture, so that it has none to see. */
float within(vec2 uv, float soft) {
  vec2 e = smoothstep(0.0, soft, uv) * smoothstep(0.0, soft, 1.0 - uv);
  return e.x * e.y;
}

/** The ground, and in the last number how much it is sea. */
vec4 dress(vec3 c, float sea, float gain) {
  vec3 deep = mix(vec3(0.012, 0.045, 0.12), vec3(0.035, 0.15, 0.29),
                  smoothstep(0.08, 0.5, c.b));
  return vec4(mix(c * gain, deep, sea), sea);
}
/** The one from far off, where the sea is blue. */
vec4 marble(vec3 c, float gain) {
  return dress(c, smoothstep(0.02, 0.10, c.b - max(c.r, c.g)), gain);
}
/** The one from nearer. Its sea is all but black, and patchy with it, so the
 *  sea from further off is left to show, or there would be a square in it. */
vec4 landsat(vec4 under, vec3 c, float show) {
  float sea = smoothstep(0.19, 0.11, max(c.r, c.g * 0.9));
  vec3 water = mix(vec3(0.03, 0.125, 0.25), under.rgb, under.a);
  return mix(under, vec4(mix(c * 0.95, water, sea), sea), show);
}

vec4 ground(vec2 where) {
  vec2 uv = vec2(where.x / 6.2831853 + 0.5, 0.5 - where.y / 3.1415927);
  // Across the date line one side is 0 and the other 1, and the card would
  // take the jump for a picture very far away.
  vec2 dx = dFdx(uv);
  vec2 dy = dFdy(uv);
  dx.x -= round(dx.x);
  dy.x -= round(dy.x);
  vec4 c = marble(textureGrad(world, uv, dx, dy).rgb, 1.35);
  c = mix(vec4(0.02, 0.08, 0.18, 1.0), c, shown[0]);
  vec2 a = inBox(europeBox, where);
  c = mix(c, marble(texture(europe, a).rgb, 1.35), within(a, 0.1) * shown[1]);
  a = inBox(britainBox, where);
  c = mix(c, marble(texture(britain, a).rgb, 1.4), within(a, 0.12) * shown[2]);
  a = inBox(munsterBox, where);
  c = landsat(c, texture(munster, a).rgb, within(a, 0.12) * shown[3]
          * smoothstep(1800e3, 700e3, height));
  a = inBox(coastBox, where);
  c = landsat(c, texture(coast, a).rgb, within(a, 0.15) * shown[4]
          * smoothstep(900e3, 260e3, height));
  return c;
}

/** One sheet of the cloud over Kinsale, this many metres up. */
vec4 sheet(vec3 ray, float up, float puff, float seed) {
  float drop = height - up;
  if (drop <= 0.0) {
    return vec4(0.0);
  }
  vec2 p = ray.xy / -ray.z * drop / puff;
  float a = layers(vec3(p + seed, time * 0.03 + seed), 5);
  float lit = layers(vec3(p + seed + sun.xy * 0.22, time * 0.03 + seed), 4);
  // They thin out in the middle until it is time to go through them, so that
  // the coast can be seen while there is still work to be done.
  float gap = smoothstep(26e3, 60e3, height) * smoothstep(1.6, 0.3, length(ray.xy / -ray.z) * 3.4);
  float thick = smoothstep(0.46, 0.72, a - gap * 0.16 + smoothstep(50e3, 9e3, height) * 0.2);
  thick *= smoothstep(260e3, 90e3, height) * smoothstep(0.0, up * 0.12, drop);
  float light = 0.88 + clamp((a - lit) * 1.5, -0.24, 0.2);
  return vec4(vec3(light) * vec3(0.98, 1.0, 1.03), thick);
}

void main() {
  vec3 ray = normalize(vec3((gl_FragCoord.xy - 0.5 * size) * lens, -1.0));
  float h = height / radius;
  // Where the ray meets the ball. h * (2 + h) is (1 + h)^2 - 1, written so as
  // not to lose the height in the rounding.
  float b = (1.0 + h) * -ray.z;
  float c = h * (2.0 + h);
  float inside = b * b - c;
  // How near the ray comes to the middle of the Earth.
  float miss = sqrt(max(0.0, (1.0 + h) * (1.0 + h) - b * b));
  vec3 space = stars(ray);
  vec3 air = vec3(0.26, 0.55, 1.0);

  // The glow round the edge, on the side the sun is.
  vec3 edge = normalize(vec3(ray.xy, 0.0) + 1e-6);
  float day = smoothstep(-0.45, 0.6, dot(normalize(edge + vec3(0, 0, 0.25)), sun));
  float glow = exp(-max(0.0, miss - 1.0) * 34.0) * 0.75
             + exp(-max(0.0, miss - 1.0) * 9.0) * 0.12;
  vec3 seen = space * (1.0 - glow * day) + air * glow * day;

  if (inside > 0.0) {
    float far = c / (b + sqrt(inside));
    vec3 n = vec3(far * ray.xy, 1.0 + h + far * ray.z);
    float s = sin(lat0);
    float k = cos(lat0);
    float north = n.y * k + n.z * s;
    float out_ = n.z * k - n.y * s;
    vec2 where = vec2(lon0 + atan(n.x, out_), asin(clamp(north, -1.0, 1.0)));
    vec4 g = ground(where);
    float light = dot(n, sun);
    float lit = smoothstep(-0.12, 0.5, light);

    // High cloud, turning a little faster than the ground, and its shadow.
    vec2 cu = vec2(where.x / 6.2831853 + 0.5 + time * 0.0004, 0.5 - where.y / 3.1415927);
    vec2 dx = dFdx(cu);
    vec2 dy = dFdy(cu);
    dx.x -= round(dx.x);
    dy.x -= round(dy.x);
    // Kinsale is left clear, and all of it goes before it can look blurred.
    float clear = mix(0.12, 1.0, smoothstep(0.03, 0.22, length(n.xy)))
                * smoothstep(250e3, 1500e3, height);
    float cloud = textureGrad(clouds, cu, dx, dy).r * clear;
    float shade = textureGrad(clouds, cu + sun.xy * vec2(-0.0022, 0.0035), dx, dy).r * clear;

    vec3 look = g.rgb;
    vec3 half_ = normalize(sun - ray);
    float glint = pow(max(0.0, dot(n, half_)), 24.0) * g.a * smoothstep(600e3, 4000e3, height);
    look += vec3(1.0, 0.9, 0.72) * glint * 0.16;
    look *= 1.0 - 0.5 * shade * (1.0 - cloud);
    look = mix(look, vec3(0.95, 0.97, 1.0), cloud * 0.94);
    look *= mix(vec3(0.012, 0.018, 0.04), vec3(1.12, 1.08, 1.02), lit);
    // Low sun is red.
    look *= mix(vec3(1.0), vec3(1.25, 0.86, 0.66), smoothstep(0.3, 0.05, light) * lit);
    // Looking through more of the air, towards the edge, everything is bluer.
    float slant = 1.0 - max(0.0, dot(n, -ray));
    float haze = 0.05 + 0.75 * pow(slant, 2.6);
    look = mix(look, air * (0.25 + 0.75 * lit), haze * lit);
    // The very edge is smoothed, as nothing else here is.
    float rim = smoothstep(0.0, 2.0, (1.0 - miss) / max(fwidth(miss), 1e-7));
    seen = mix(seen, look, rim);

    if (height < 260e3) {
      for (int i = 0; i < 6; i++) {
        float f = float(i);
        vec4 s_ = sheet(ray, 3000.0 * pow(1.55, f), 5200.0 * pow(1.4, f), f * 13.7);
        seen = mix(seen, s_.rgb, s_.a);
      }
    }
  }
  seen = mix(seen, grey, greyness);
  // A little noise, or the dark side of the sky comes out in stripes.
  seen += (hash(vec3(gl_FragCoord.xy, time)) - 0.5) / 255.0;
  color = vec4(seen, 1.0);
}
`;
