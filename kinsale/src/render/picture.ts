import * as THREE from "three";
import {warm} from "./warm";
import {BURST, CLOUDS, LIGHT, Quality, SKY} from "../config";
import {COVER_GLSL, Pass, SKY_GLSL, air, fluff, holes} from "./air";

// Everything between the scene and the screen.
//
// The scene is drawn with its true brightnesses, which run far past what a
// screen can show. Then, from that and from how far away each pixel is: the
// clouds, the soft shade where two surfaces meet, the haze over distance,
// the glare round anything very bright, and last the exposure that fits it
// all to a screen — the things a camera and the air do for nothing.

const VIEW_GLSL = /* glsl */ `
uniform sampler2D depthMap;
uniform mat4 unproject;
uniform mat4 cameraWorld;
uniform float near;
uniform float far;
float metresAt(vec2 uv) {
  float z = texture2D(depthMap, uv).r * 2.0 - 1.0;
  return 2.0 * near * far / (far + near - z * (far - near));
}
vec3 rayAt(vec2 uv) {
  vec4 p = unproject * vec4(uv * 2.0 - 1.0, 1.0, 1.0);
  return p.xyz / -p.z;
}
`;

/** A pattern of numbers for spreading samples about that looks like fine
 *  grain, not like noise. */
const GRAIN_GLSL = /* glsl */ `
float grain(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}
`;

export class Picture {
  private readonly scene: THREE.WebGLRenderTarget;
  private readonly cloudMap: THREE.WebGLRenderTarget;
  private readonly corners: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private readonly glare: Array<THREE.WebGLRenderTarget> = [];
  private readonly clouds: Pass;
  private readonly shade: Pass;
  private readonly smooth: Pass;
  private readonly shrink: Pass;
  private readonly spread: Pass;
  private readonly develop: Pass;
  /** The finished picture, and what takes the steps out of its edges. */
  private readonly developed: THREE.WebGLRenderTarget;
  private readonly edges: Pass;
  /** What can be done without: see render/ease.ts. */
  private cloudShare = 1;
  private cornersToo = true;
  private readonly eye = {
    depthMap: {value: null as THREE.Texture | null},
    unproject: {value: new THREE.Matrix4()},
    cameraWorld: {value: new THREE.Matrix4()},
    eyeAt: {value: new THREE.Vector3()},
    near: {value: 1},
    far: {value: 1},
  };

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly quality: Quality,
  ) {
    const hdr = (samples: number, depth: boolean): THREE.WebGLRenderTarget =>
      new THREE.WebGLRenderTarget(1, 1, {
        type: THREE.HalfFloatType,
        samples,
        depthBuffer: depth,
      });
    this.scene = hdr(quality.samples, true);
    this.scene.depthTexture = new THREE.DepthTexture(
      1,
      1,
      THREE.UnsignedIntType,
    );
    this.eye.depthMap.value = this.scene.depthTexture;
    this.cloudMap = hdr(0, false);
    this.corners = [hdr(0, false), hdr(0, false)];
    for (let i = 0; i < 6; i++) {
      this.glare.push(hdr(0, false));
    }

    const {sunDir, sunColor, zenith, horizon, skyPower, dusk} = air;
    const {cover, drift, exposure} = air;
    const sky = {sunDir, sunColor, zenith, horizon, skyPower, dusk};
    this.clouds = new Pass(
      /* glsl */ `
      precision highp sampler3D;
      varying vec2 at;
      uniform vec3 eyeAt;
      uniform sampler3D fluff;
      ${VIEW_GLSL}
      ${SKY_GLSL}
      ${COVER_GLSL}
      ${GRAIN_GLSL}
      uniform vec4 holes[${BURST.holes}];
      const float BASE = ${CLOUDS.base.toFixed(1)};
      const float DEEP = ${CLOUDS.depth.toFixed(1)};
      const float CURVE = ${CLOUDS.curve.toFixed(1)};
      // Height above the ground's curve.
      float heightOf(vec3 p) {
        vec2 q = p.xz - eyeAt.xz;
        return p.y + dot(q, q) / (2.0 * CURVE);
      }
      float density(vec3 p, bool fine) {
        float h = (heightOf(p) - BASE) / DEEP;
        if (h < 0.0 || h > 1.0) return 0.0;
        vec3 q = p + vec3(drift.x, 0.0, drift.y);
        vec2 lumps = texture(fluff, q / 1500.0).rg;
        // The map is read a little to one side or the other as you climb
        // through a cloud, or every heap would be a tidy cone.
        vec2 push = (lumps - 0.45) * 420.0 * h;
        float c = texture2D(cover, (q.xz + push) / ${CLOUDS.tile.toFixed(1)}, 0.0).r;
        if (c < 0.02) return 0.0;
        // Flat underneath and heaped on top: the higher up, the thicker the
        // map must be for there to be any cloud, so each heap draws in to a
        // crown, and its foot is tucked under a little.
        float need = 0.06 + 0.2 * (1.0 - smoothstep(0.0, 0.2, h)) + 0.86 * pow(h, 1.35);
        float shape = clamp((c - need) * ${CLOUDS.edge.toFixed(2)}, 0.0, 1.0) * smoothstep(0.0, 0.16, h);
        float d = shape - (1.0 - lumps.r) * 0.34;
        // Where somebody has flown through it there is less, or none.
        for (int i = 0; i < ${BURST.holes}; i++) {
          if (holes[i].w > 0.0) {
            float far = distance(q, holes[i].xyz) / holes[i].w;
            d -= 1.4 * smoothstep(1.0, 0.6, far + (lumps.g - 0.5) * 0.7);
          }
        }
        if (d <= 0.0) return 0.0;
        if (fine) {
          // Torn to wisps, combed out along the way the wind blows, with only
          // a little billowing at the crown.
          vec3 comb = vec3(q.x * 0.9 - q.z * 0.42, q.y * 1.6, (q.x * 0.42 + q.z * 0.9) * 2.1);
          vec2 w = texture(fluff, comb / 900.0 + vec3(0.0, airLift, 0.0)).rg;
          float w2 = texture(fluff, comb / 290.0).g;
          float puff = 1.0 - (w.r * 0.6 + w2 * 0.4);
          d -= mix(1.0 - puff, puff, clamp(h * 1.6, 0.0, 0.6)) * 0.55 * (1.0 - smoothstep(0.0, 0.7, d));
        }
        return clamp(d * ${CLOUDS.thick.toFixed(2)}, 0.0, 1.0);
      }
      // The two distances at which a line of sight is level with something
      // that starts this far under the eye, nearer first; -1 for never.
      vec2 crossings(float k, float dy, float under) {
        if (k < 1e-9) return vec2(-under / dy);
        float inside = dy * dy - 4.0 * k * under;
        if (inside < 0.0) return vec2(-1.0);
        float q = -0.5 * (dy + (dy < 0.0 ? -1.0 : 1.0) * sqrt(inside));
        float a = q / k, b = under / q;
        return vec2(min(a, b), max(a, b));
      }
      void main() {
        gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
        float raw = texture2D(depthMap, at).r;
        // From under them a cloud is never in front of anything but sky.
        bool below = eyeAt.y < BASE;
        if (below && raw < 0.999999) return;
        vec3 v = rayAt(at);
        vec3 d = normalize(mat3(cameraWorld) * v);
        if (below && d.y < 0.008) return;
        // Where the line of sight enters and leaves the layer of cloud, on
        // a curve that brings far cloud down to the horizon.
        float k = (1.0 - d.y * d.y) / (2.0 * CURVE);
        vec2 low = crossings(k, d.y, eyeAt.y - BASE);
        vec2 high = crossings(k, d.y, eyeAt.y - BASE - DEEP);
        float t0, t1;
        if (below) {
          t0 = low.y;
          t1 = high.y;
        } else {
          // Inside the layer it starts here; from above, where the line of
          // sight first comes down through the top. It ends at the bottom,
          // or back out of the top, or at a hill standing in it.
          bool over = eyeAt.y > BASE + DEEP;
          if (over && (high.x < 0.0 || d.y >= 0.0)) return;
          t0 = over ? high.x : 0.0;
          t1 = over || d.y < 0.0 ? high.y : max(high.x, high.y);
          if (low.x > 0.0) t1 = min(t1, low.x);
          if (raw < 0.999999) t1 = min(t1, metresAt(at) * length(v));
          if (t1 <= t0) return;
        }
        if (t0 > 42000.0) return;
        t1 = min(t1, t0 + 9000.0);
        // Steps lengthen with distance, as detail does.
        float dt = max((t1 - t0) / 110.0, max(28.0, t0 * 0.009));
        // Each pixel of a four by four block starts a sixteenth of a step on
        // from another, and the block is averaged when it is drawn: sixteen
        // times the steps for the price of one.
        ivec2 g = ivec2(gl_FragCoord.xy) & 3;
        int m = g.x ^ g.y;
        int bayer = ((m & 1) << 3) | ((g.y & 1) << 2) | ((m & 2)) | ((g.y & 2) >> 1);
        float t = t0 + dt * (float(bayer) + 0.5) / 16.0;
        float through = 1.0;
        vec3 light = vec3(0.0);
        float facing = dot(d, sunDir);
        // Bright-edged against the sun, plain white away from it.
        float g1 = 0.72, g2 = -0.15;
        float phase = mix((1.0 - g2 * g2) / pow(1.0 + g2 * g2 - 2.0 * g2 * facing, 1.5),
                          (1.0 - g1 * g1) / pow(1.0 + g1 * g1 - 2.0 * g1 * facing, 1.5), 0.32);
        vec3 sunLight = sunColor * 2.9;
        vec3 skyTop = skyColor(vec3(0.0, 1.0, 0.0));
        vec3 skyLow = skyColor(normalize(vec3(d.x, 0.12, d.z)));
        float seenAt = 0.0, seen = 0.0;
        bool inside = false;
        float go = dt;
        for (int i = 0; i < ${CLOUDS.steps}; i++) {
          if (t > t1) break;
          vec3 p = eyeAt + d * t;
          float n = density(p, true);
          if (n <= 0.003) {
            inside = false;
            go = dt;
            t += go;
            continue;
          }
          if (!inside) {
            // Find just where the cloud's edge is, and start from there in
            // short steps. Starting wherever a step happened to land puts
            // the same steps on every pixel, and they show as contour lines.
            float lo = max(t0, t - go), hi = t;
            for (int j = 0; j < 5; j++) {
              float mid = (lo + hi) * 0.5;
              if (density(eyeAt + d * mid, true) > 0.003) hi = mid; else lo = mid;
            }
            inside = true;
            go = dt * 0.22;
            t = hi + go * (float(bayer) + 0.5) / 16.0;
            p = eyeAt + d * t;
            n = density(p, true);
          }
          {
            float deep = 0.0;
            float step_ = 24.0 + 24.0 * fract(float(bayer) * 0.4375 + 0.03);
            vec3 q = p;
            for (int j = 0; j < ${CLOUDS.lightSteps}; j++) {
              q += sunDir * step_;
              deep += density(q, j < 2) * step_;
              step_ *= 1.75;
            }
            float h = clamp((heightOf(p) - BASE) / DEEP, 0.0, 1.0);
            // Light scatters many times inside a cloud: deep in, it dims far
            // more slowly than a straight line through fog would say.
            float beam = max(exp(-deep * 0.016), 0.55 * exp(-deep * 0.0042)) * (1.0 - 0.55 * exp(-n * 5.0));
            vec3 lit = sunLight * beam * phase + mix(skyLow * 0.62, skyTop * 1.25, h) * (0.42 + 0.5 * h);
            float block = exp(-n * go * 0.021);
            light += through * lit * (1.0 - block);
            seenAt += through * (1.0 - block) * t; seen += through * (1.0 - block);
            through *= block;
            if (through < 0.015) { through = 0.0; break; }
          }
          t += go;
          go = min(dt, go * 1.3);
        }
        // Far clouds sink into the haze.
        if (seen > 0.0) {
          float away = seenAt / seen;
          float lost = 1.0 - exp(-max(0.0, away - 2500.0) * 0.000075);
          float cover_ = 1.0 - through;
          light = mix(light, skyColor(d) * cover_, lost);
        }
        gl_FragColor = vec4(light, through);
      }`.replace("airLift", "(drift.x * 0.0006)"),
      {...this.eye, ...sky, cover, drift, holes, fluff: {value: fluff()}},
    );

    // Where surfaces crowd together less of the sky can see in. Looks about
    // each spot for others standing up in front of it.
    this.shade = new Pass(
      /* glsl */ `
      varying vec2 at;
      uniform vec2 pixel;
      uniform float zoom;
      ${VIEW_GLSL}
      ${GRAIN_GLSL}
      vec3 spot(vec2 uv) { return rayAt(uv) * metresAt(uv); }
      void main() {
        float raw = texture2D(depthMap, at).r;
        if (raw > 0.99999) { gl_FragColor = vec4(1.0, 60000.0, 0.0, 1.0); return; }
        vec3 p = spot(at);
        // The flatter of the two sides, so an edge does not bend the answer.
        vec3 l = p - spot(at - vec2(pixel.x, 0.0)), r = spot(at + vec2(pixel.x, 0.0)) - p;
        vec3 b = p - spot(at - vec2(0.0, pixel.y)), t = spot(at + vec2(0.0, pixel.y)) - p;
        vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
        float dist = -p.z;
        float reach = ${LIGHT.cornerReach.toFixed(2)} * (1.0 + dist * 0.012);
        float across = min(reach * zoom / dist, 0.16);
        float turn = grain(gl_FragCoord.xy) * 6.28318;
        float sum = 0.0;
        for (int i = 0; i < CORNER_SAMPLES; i++) {
          float f = (float(i) + 0.5) / float(CORNER_SAMPLES);
          float a = turn + f * 6.28318 * 4.0;
          vec2 o = vec2(cos(a), sin(a) * pixel.y / pixel.x) * across * f;
          vec3 v = spot(at + o) - p;
          float d2 = dot(v, v);
          float fall = max(0.0, 1.0 - d2 / (reach * reach));
          sum += max(0.0, dot(v, n) - 0.012 - dist * 0.0009) / (sqrt(d2) + 0.02) * fall * f * 2.0;
        }
        float open = max(0.0, 1.0 - sum / float(CORNER_SAMPLES) * ${(LIGHT.cornerDark * 2).toFixed(2)});
        gl_FragColor = vec4(open, dist, 0.0, 1.0);
      }`.replaceAll("CORNER_SAMPLES", String(quality.corners)),
      {...this.eye, pixel: {value: new THREE.Vector2()}, zoom: {value: 1}},
    );
    this.smooth = new Pass(
      /* glsl */ `
      varying vec2 at;
      uniform sampler2D from;
      uniform vec2 along;
      void main() {
        vec2 c = texture2D(from, at).rg;
        float sum = c.r, w = 1.0;
        for (int i = -4; i <= 4; i++) {
          if (i == 0) continue;
          vec2 s = texture2D(from, at + along * float(i)).rg;
          float k = max(0.0, 1.0 - abs(s.g - c.g) / (0.06 + c.g * 0.02));
          sum += s.r * k; w += k;
        }
        gl_FragColor = vec4(sum / w, c.g, 0.0, 1.0);
      }`,
      {from: {value: null}, along: {value: new THREE.Vector2()}},
    );

    this.shrink = new Pass(
      /* glsl */ `
      varying vec2 at;
      uniform sampler2D from;
      uniform vec2 pixel;
      uniform float cap;
      vec3 s(vec2 o) { return min(texture2D(from, at + o * pixel).rgb, vec3(cap)); }
      void main() {
        vec3 c = s(vec2(0.0)) * 4.0 + s(vec2(-1.0)) + s(vec2(1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0));
        gl_FragColor = vec4(c / 8.0, 1.0);
      }`,
      {
        from: {value: null},
        pixel: {value: new THREE.Vector2()},
        cap: {value: 60},
      },
    );
    this.spread = new Pass(
      /* glsl */ `
      varying vec2 at;
      uniform sampler2D from;
      uniform vec2 pixel;
      vec3 s(vec2 o) { return texture2D(from, at + o * pixel).rgb; }
      void main() {
        vec3 c = (s(vec2(-1.0)) + s(vec2(1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0))) * 2.0
          + s(vec2(-2.0, 0.0)) + s(vec2(2.0, 0.0)) + s(vec2(0.0, -2.0)) + s(vec2(0.0, 2.0));
        gl_FragColor = vec4(c / 12.0, 1.0);
      }`,
      {from: {value: null}, pixel: {value: new THREE.Vector2()}},
      THREE.AdditiveBlending,
    );

    this.develop = new Pass(
      /* glsl */ `
      varying vec2 at;
      uniform sampler2D sceneMap;
      uniform sampler2D cloudMap;
      uniform sampler2D cornerMap;
      uniform sampler2D glareMap;
      uniform vec3 eyeAt;
      uniform vec2 pixel;
      uniform vec2 cornerPixel;
      uniform vec2 cloudPixel;
      ${VIEW_GLSL}
      uniform float exposure;
      ${SKY_GLSL}
      // How much each of three pairs of dots counts for, and where between
      // the two to look.
      void pairs(float f, out vec3 w, out vec3 o) {
        vec3 a = vec3(f + 2.0, f, 2.0 - f) / 3.0;
        vec3 b = vec3(f + 1.0, 1.0 - f, 3.0 - f) / 3.0;
        a = 1.0 - a * a;
        b = 1.0 - b * b;
        a *= a;
        b *= b;
        w = a + b;
        o = vec3(-2.0, 0.0, 2.0) + b / w;
        w /= w.x + w.y + w.z;
      }
      ${GRAIN_GLSL}
      // Fits a scene of any brightness to a screen: a filmic curve, but
      // applied mostly to brightness and only a little to each colour, so a
      // red shop in full sun stays the red it was painted.
      vec3 curve(vec3 x) {
        return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
      }
      vec3 film(vec3 c) {
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        vec3 kept = c * (curve(vec3(l)) / max(l, 1e-4));
        vec3 bled = curve(c);
        return clamp(mix(kept, bled, 0.62), 0.0, 1.0);
      }
      void main() {
        vec3 c = texture2D(sceneMap, at).rgb;
        float raw = texture2D(depthMap, at).r;
        vec3 v = rayAt(at);
        vec3 d = normalize(mat3(cameraWorld) * v);
        // The clouds were sampled at scattered depths; averaging a few
        // neighbours turns the scatter back into softness.
        // They are weighed by how far off they are, from the middle of this
        // very spot: all alike, each dot of the small picture was a square in
        // the big one, and a wisp was a window in the sky. It is six dots each
        // way, but the card will look at a pair for the price of one if it is
        // asked for a place between them: so it is nine looks and not
        // thirty-six, which a tablet could feel.
        vec2 dot_ = at / cloudPixel - 0.5;
        vec2 home = floor(dot_);
        vec2 f = dot_ - home;
        vec3 wx, wy, ox, oy;
        pairs(f.x, wx, ox);
        pairs(f.y, wy, oy);
        vec4 cloud = vec4(0.0);
        for (int j = 0; j < 3; j++) {
          for (int i = 0; i < 3; i++) {
            vec2 to = home + vec2(ox[i], oy[j]) + 0.5;
            cloud += texture2D(cloudMap, to * cloudPixel) * wx[i] * wy[j];
          }
        }
        if (raw <= 0.999999) {
          float m = metresAt(at);
          // The shade was worked out at half size: take it from whichever
          // neighbours are at this pixel's own distance.
          float sum = 0.0, w = 1e-4;
          for (int i = 0; i < 4; i++) {
            vec2 o = vec2(i % 2, i / 2) - 0.5;
            vec2 s = texture2D(cornerMap, at + o * cornerPixel).rg;
            float k = 1.0 / (0.02 + abs(s.g - m) / (0.05 + m * 0.01));
            sum += s.r * k; w += k;
          }
          float open = sum / w;
          // Sunlight gets into corners the sky does not, so the brighter a
          // thing is the less of this it takes.
          float bright = dot(c, vec3(0.3, 0.6, 0.1));
          open = mix(open, 1.0, 0.45 * smoothstep(0.6, 2.4, bright));
          // Light bounced round a coloured corner keeps the colour.
          vec3 tint = c / max(max(c.r, max(c.g, c.b)), 1e-3);
          c *= mix(vec3(open), vec3(1.0), (1.0 - open) * 0.35 * tint);

          float dist = m * length(v);
          float y0 = eyeAt.y, dy = d.y * dist;
          float H = ${LIGHT.hazeHeight.toFixed(1)};
          float along = abs(dy) < 0.5 ? exp(-y0 / H) : H * (exp(-y0 / H) - exp(-(y0 + dy) / H)) / dy;
          float lost = 1.0 - exp(-dist * ${LIGHT.haze.toFixed(6)} * max(0.0, along));
          vec3 airC = skyColor(normalize(vec3(d.x, max(0.03, d.y), d.z)));
          c = mix(c, airC, lost);
        }
        c = c * cloud.a + cloud.rgb;
        c = mix(c, texture2D(glareMap, at).rgb, ${LIGHT.bloom.toFixed(3)});
        c *= ${LIGHT.exposure.toFixed(3)} * exposure;
        // A lens is a little dimmer at its edges.
        vec2 q = at - 0.5;
        c *= 1.0 - dot(q, q) * 0.38;
        c = film(c);
        c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
        // Half a step of grain, so a clear sky does not show its bands.
        gl_FragColor = vec4(c + (grain(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
      }`,
      {
        ...this.eye,
        ...sky,
        exposure,
        sceneMap: {value: this.scene.texture},
        cloudMap: {value: this.cloudMap.texture},
        cornerMap: {value: this.corners[0].texture},
        glareMap: {value: this.glare[0].texture},
        pixel: {value: new THREE.Vector2()},
        cornerPixel: {value: new THREE.Vector2()},
        cloudPixel: {value: new THREE.Vector2()},
      },
    );

    // Slanting edges come out as steps where there are few samples to a dot,
    // or none; and even with some, where something in the sun is against
    // something dark, since they are averaged before the film sees them. So
    // the finished picture is gone over: wherever it changes sharply, it is
    // blurred along the edge and not across it.
    this.developed = new THREE.WebGLRenderTarget(1, 1, {depthBuffer: false});
    this.edges = new Pass(
      /* glsl */ `
      varying vec2 at;
      uniform sampler2D from;
      uniform vec2 pixel;
      float bright(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
      vec3 s(vec2 o) { return texture2D(from, at + o * pixel).rgb; }
      void main() {
        vec3 c = s(vec2(0.0));
        float m = bright(c);
        float nw = bright(s(vec2(-1.0, 1.0))), ne = bright(s(vec2(1.0)));
        float sw = bright(s(vec2(-1.0))), se = bright(s(vec2(1.0, -1.0)));
        float low = min(m, min(min(nw, ne), min(sw, se)));
        float high = max(m, max(max(nw, ne), max(sw, se)));
        if (high - low < max(0.04, high * 0.11)) {
          gl_FragColor = vec4(c, 1.0);
          return;
        }
        vec2 along = vec2(sw + se - nw - ne, ne + se - nw - sw);
        float little = max((nw + ne + sw + se) * 0.03, 0.008);
        along /= min(abs(along.x), abs(along.y)) + little;
        along = clamp(along, -8.0, 8.0);
        vec3 a = 0.5 * (s(along * (-1.0 / 6.0)) + s(along / 6.0));
        vec3 b = a * 0.5 + 0.25 * (s(along * -0.5) + s(along * 0.5));
        float l = bright(b);
        gl_FragColor = vec4(l < low || l > high ? a : b, 1.0);
      }`,
      {
        from: {value: this.developed.texture},
        pixel: {value: new THREE.Vector2()},
      },
    );
  }

  /** What the town is drawn into, dots. */
  get size(): {x: number; y: number} {
    return {x: this.scene.width, y: this.scene.height};
  }

  /** Before the next `resize`. */
  ease(clouds: number, corners: boolean): void {
    this.cloudShare = clouds;
    this.cornersToo = corners;
  }

  /** Has the graphics card get ready to draw all this, which for a phone is
   *  many seconds' work. Asked for beforehand it does it by itself, and the
   *  page goes on; asked for in the middle of drawing, everything waits. */
  async prepare(scene: THREE.Scene, camera: THREE.Camera): Promise<void> {
    this.renderer.setRenderTarget(this.scene);
    const ready = this.renderer.compileAsync(scene, camera);
    this.renderer.setRenderTarget(null);
    await ready;
  }

  /** The same for one thing that came later: see render/warm.ts. */
  warm(
    thing: THREE.Object3D,
    scene: THREE.Scene,
    camera: THREE.Camera,
  ): Promise<void> {
    const {renderer, quality} = this;
    return warm(renderer, thing, camera, scene, this.scene, quality.made);
  }

  resize(width: number, height: number): void {
    const half = (n: number, by: number): number =>
      Math.max(1, Math.round(n * by));
    this.scene.setSize(width, height);
    this.developed.setSize(width, height);
    const c = this.quality.clouds * this.cloudShare;
    this.cloudMap.setSize(half(width, c), half(height, c));
    for (const t of this.corners) {
      t.setSize(half(width, 0.5), half(height, 0.5));
    }
    this.glare.forEach((t, i) =>
      t.setSize(half(width, 0.5 ** (i + 1)), half(height, 0.5 ** (i + 1))),
    );
  }

  draw(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const r = this.renderer;
    r.setRenderTarget(this.scene);
    r.render(scene, camera);

    const {eye} = this;
    eye.unproject.value.copy(camera.projectionMatrixInverse);
    eye.cameraWorld.value.copy(camera.matrixWorld);
    eye.eyeAt.value.copy(camera.position);
    eye.near.value = camera.near;
    eye.far.value = camera.far;

    this.clouds.draw(r, this.cloudMap);

    const [a, b] = this.corners;
    const s = this.shade.material.uniforms;
    s.pixel.value.set(1 / a.width, 1 / a.height);
    s.zoom.value = camera.projectionMatrix.elements[0] / 2;
    if (this.cornersToo) {
      this.shade.draw(r, a);
      const m = this.smooth.material.uniforms;
      m.from.value = a.texture;
      m.along.value.set(1 / a.width, 0);
      this.smooth.draw(r, b);
      m.from.value = b.texture;
      m.along.value.set(0, 1 / a.height);
      this.smooth.draw(r, a);
    } else {
      // Every one of them open to the sky.
      r.setRenderTarget(a);
      r.setClearColor(0xff0000, 1);
      r.clear();
      r.setClearColor(0x000000, 1);
    }

    let from: THREE.WebGLRenderTarget = this.scene;
    for (const to of this.glare) {
      const u = this.shrink.material.uniforms;
      u.from.value = from.texture;
      u.pixel.value.set(1 / from.width, 1 / from.height);
      this.shrink.draw(r, to);
      from = to;
    }
    const kept = r.autoClear;
    r.autoClear = false;
    for (let i = this.glare.length - 1; i > 0; i--) {
      const u = this.spread.material.uniforms;
      u.from.value = this.glare[i].texture;
      u.pixel.value.set(0.5 / this.glare[i].width, 0.5 / this.glare[i].height);
      this.spread.draw(r, this.glare[i - 1]);
    }
    r.autoClear = kept;

    const d = this.develop.material.uniforms;
    d.cornerPixel.value.set(1 / a.width, 1 / a.height);
    d.cloudPixel.value.set(1 / this.cloudMap.width, 1 / this.cloudMap.height);
    this.develop.draw(r, this.developed);
    this.edges.material.uniforms.pixel.value.set(
      1 / this.developed.width,
      1 / this.developed.height,
    );
    this.edges.draw(r, null);
  }
}

/** Angle from the middle of the sun to its edge, as a cosine. */
export const SUN_EDGE = Math.cos(THREE.MathUtils.degToRad(SKY.sunWidth / 2));
