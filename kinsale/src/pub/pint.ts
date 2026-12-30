import * as THREE from "three";
import {PUB} from "../config";
import {canvas} from "./joinery";
import {type Brand, inside, outside} from "./stout";

// A pint glass and what is in it.
//
// The stout is the inside of the glass, cut off level wherever the top of it
// comes to: what is over that is not drawn, and where that lets the far side of
// it be seen from within, it is the top of the stout that is there. So it lies
// flat however the glass is held.

const NOISE = /* glsl */ `
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
}
/** Small round bubbles, some to every square. */
float bubbles(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float best = 1.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    vec2 o = vec2(float(x), float(y));
    vec2 c = o + vec2(hash(i + o), hash(i + o + 17.3)) - f;
    best = min(best, length(c) - 0.25 * hash(i + o + 5.1));
  }
  return best;
}
`;

export {NOISE as STOUT_NOISE};

/** Colour of the stout itself, `h` from 0 at the bottom of it to 1 under the
 *  head: black from the bottom up, and what is still brown all streaming down
 *  the glass, as it does. `around` is how far round the glass. */
export const STOUT_GLSL = /* glsl */ `
${NOISE}
vec3 stoutColour(float around, float h, float metres, float cloud, float time) {
  float front = 1.0 - pow(cloud, 0.62);
  float wander = 0.12 * (noise(vec2(around * 5.0, time * 0.7)) - 0.5);
  float brown = smoothstep(front - 0.32, front + 0.1, h + wander) * smoothstep(0.0, 0.1, cloud);
  // Curtains of small bubbles, going down: quick, and in waves.
  float fall = metres * 130.0 + time * 5.2;
  float waves = noise(vec2(around * 7.0 + 0.6 * noise(vec2(fall * 0.3, around * 3.0)), fall * 0.55));
  float fine = noise(vec2(around * 60.0, fall * 2.2));
  float surge = 0.5 + 0.5 * sin(fall * 0.42 + 4.0 * noise(vec2(around * 3.0, time * 0.4)));
  float light = brown * (0.3 + 0.42 * waves + 0.22 * fine + 0.3 * surge * waves);
  vec3 black = vec3(0.0065, 0.0028, 0.0018);
  vec3 tan_ = vec3(0.42, 0.205, 0.082);
  return mix(black, tan_, clamp(light, 0.0, 1.0));
}
vec3 creamColour(vec2 p, float rough) {
  float b = bubbles(p * 900.0);
  float c = bubbles(p * 420.0 + 7.0);
  vec3 cream = vec3(1.02, 0.75, 0.42);
  float dents = smoothstep(0.12, 0.0, b) * 0.1 + smoothstep(0.1, 0.0, c) * (0.05 + 0.22 * rough);
  return cream * (1.0 - dents);
}
`;

const PROFILE = 40;
/** How far a head can stand up over the brim, metres. */
const DOME = 0.009;
/** How many widths of the glass, bottom to top, the shader is told. */
const WIDTHS = 21;

function lathe(
  radius: (y: number) => number,
  from: number,
  to: number,
  closed: boolean,
): THREE.LatheGeometry {
  const rows: Array<THREE.Vector2> = [];
  if (closed) {
    rows.push(new THREE.Vector2(0.0001, from));
  }
  for (let k = 0; k <= PROFILE; k++) {
    const y = from + ((to - from) * k) / PROFILE;
    rows.push(new THREE.Vector2(radius(y), y));
  }
  if (closed) {
    // Room over the brim for a head that stands proud of it.
    for (let k = 1; k <= 6; k++) {
      const a = (k / 6) * (Math.PI / 2);
      rows.push(
        new THREE.Vector2(
          Math.max(0.0001, radius(to) * Math.cos(a)),
          to + DOME * Math.sin(a),
        ),
      );
    }
  }
  return new THREE.LatheGeometry(rows, 48);
}

/** What is lettered on the glass, on the side towards whoever holds it. */
const lettering: Record<
  Brand,
  (g: CanvasRenderingContext2D, w: number, h: number) => void
> = {
  murphys: (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (const [by, colour] of [
      [1, "#c9a24a"],
      [0.93, "#a8161f"],
      [0.8, "#c9a24a"],
      [0.77, "#f4ead0"],
    ] as const) {
      g.fillStyle = colour;
      g.beginPath();
      g.ellipse(w / 2, h / 2, w * 0.46 * by, h * 0.44 * by, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.textAlign = "center";
    g.fillStyle = "#1a1412";
    g.font = `bold ${h * 0.17}px Georgia, serif`;
    g.fillText("Murphy’s", w / 2, h * 0.52, w * 0.62);
    g.fillStyle = "#a8161f";
    g.font = `bold ${h * 0.072}px Georgia, serif`;
    g.fillText("IRISH STOUT", w / 2, h * 0.65, w * 0.5);
    g.fillText("CORK", w / 2, h * 0.34, w * 0.3);
  },
  guinness: (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.save();
    g.translate(w / 2, h * 0.36);
    g.scale(h * 0.0034, h * 0.0034);
    g.strokeStyle = "#d9ab4c";
    g.lineWidth = 11;
    g.beginPath();
    g.moveTo(-28, -70);
    g.quadraticCurveTo(-34, 10, -6, 74);
    g.quadraticCurveTo(38, 20, 40, -54);
    g.bezierCurveTo(20, -88, 2, -38, -28, -70);
    g.stroke();
    g.lineWidth = 2.5;
    for (let k = 1; k < 8; k++) {
      g.beginPath();
      g.moveTo(-26 + k * 8, -62);
      g.lineTo(-22 + k * 7, 34 - Math.abs(k - 3) * 9);
      g.stroke();
    }
    g.restore();
    g.fillStyle = "#f3ead2";
    g.textAlign = "center";
    g.font = `bold ${h * 0.17}px Georgia, serif`;
    g.fillText("GUINNESS", w / 2, h * 0.87, w * 0.9);
  },
};

export interface Contents {
  /** Heights over the foot of the glass, square to the top of it: of the
   *  top of it all, and of the bottom of the head. */
  top: number;
  under: number;
  /** The lowest part of the inside of the glass, the same way. */
  bottom: number;
  cloud: number;
  /** How much the top of it is being stirred up, from 0 to 1. */
  stir: number;
  /** How uneven the head is, from 0 to 1. */
  coarse: number;
  /** How far off level the top of it has swung, radians. */
  swing: number;
}

export class Pint {
  readonly group = new THREE.Group();
  private readonly stout: THREE.ShaderMaterial;

  constructor(readonly brand: Brand) {
    const {tall, base} = PUB.glass;
    const brim = tall - 0.0005;
    const within = (y: number): number => inside(brand, y) - 0.0002;
    this.stout = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        foot: {value: new THREE.Vector3()},
        up: {value: new THREE.Vector3(0, 1, 0)},
        own: {value: new THREE.Matrix4()},
        wide: {
          value: Array.from({length: WIDTHS}, (_, k) =>
            within(base + ((brim - base) * k) / (WIDTHS - 1)),
          ),
        },
        top: {value: -1},
        under: {value: -1},
        bottom: {value: 0},
        cloud: {value: 0},
        stir: {value: 0},
        coarse: {value: 0},
        time: {value: 0},
        lamp: {value: new THREE.Vector3(0.3, 0.8, 0.5).normalize()},
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        varying vec3 vOwn;
        varying vec3 vN;
        void main() {
          vOwn = position;
          vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
          vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float top, under, bottom, cloud, stir, coarse, time;
        uniform vec3 lamp, foot, up;
        uniform mat4 projectionMatrix, own;
        uniform float wide[${WIDTHS}];
        varying vec3 vWorld;
        varying vec3 vOwn;
        varying vec3 vN;
        ${STOUT_GLSL}
        /** How far it is from the middle of the glass to the inside of it. */
        float wideAt(float y) {
          float over = max(0.0, y - ${brim.toFixed(4)}) / ${DOME.toFixed(4)};
          float k = clamp((y - ${base.toFixed(4)}) / ${(brim - base).toFixed(4)}, 0.0, 1.0) * ${(WIDTHS - 1).toFixed(1)};
          int low = min(int(k), ${WIDTHS - 2});
          return mix(wide[low], wide[low + 1], k - float(low)) * sqrt(max(0.0, 1.0 - over * over));
        }
        void main() {
          // How far this is up from the foot of the glass, square to the top of
          // the stout: which swings about, and is not always level.
          float rise = dot(vWorld - foot, up);
          float ripple = stir * 0.0011 * (sin(vWorld.x * 260.0 + time * 17.0) + sin(vWorld.z * 230.0 - time * 14.0));
          // A head of big bubbles and small stands in lumps.
          float lumps = coarse * min(0.004, 0.35 * max(0.0, top - under));
          float around = atan(vOwn.x, vOwn.z);
          float high = top + ripple - lumps * noise(vec2(around * 3.0 + 9.0, 2.0));
          if (rise > high) discard;
          vec3 eye = normalize(cameraPosition - vWorld);
          float thick = max(0.0, top - under);
          vec3 c;
          gl_FragDepth = gl_FragCoord.z;
          if (!gl_FrontFacing) {
            // Looking down through the cut: this is the top of it.
            vec3 way = vWorld - cameraPosition;
            float t = (top - dot(cameraPosition - foot, up)) / min(-1e-4, dot(way, up));
            vec2 p = cameraPosition.xz + way.xz * t;
            // What is drawn here is the far side of the glass, but the top of
            // the stout is nearer than that: without saying so, the tips of the
            // fingers round the back of the glass came up through the head. Only
            // where it is in the glass, though: seen through the front of it,
            // that is out in the air, and would hide the front.
            vec3 hit = cameraPosition + way * t;
            vec3 within = (own * vec4(hit, 1.0)).xyz;
            if (t < 1.0 && length(within.xz) < wideAt(within.y) - 0.0003) {
              vec4 cut = projectionMatrix * viewMatrix * vec4(hit, 1.0);
              gl_FragDepth = 0.5 * cut.z / cut.w + 0.5;
            }
            float swirl = noise(p * 90.0 + vec2(time * 0.25 * stir));
            vec3 cream = creamColour(p, stir) * (0.93 + 0.12 * swirl);
            vec3 dark = stoutColour(p.x * 40.0, 1.0, p.y, cloud, time);
            c = mix(dark, cream, smoothstep(0.0004, 0.003, thick));
            float big = bubbles(p * 130.0);
            c *= 1.0 - coarse * (0.42 * smoothstep(0.1, -0.02, big) + 0.12 * smoothstep(0.35, 0.1, big));
            c *= 0.97;
          } else {
            float edge = under + (0.0012 + 0.009 * coarse * step(0.0005, thick)) * (noise(vec2(around * 14.0, time * 0.3)) - 0.5);
            float body = clamp((rise - bottom) / max(0.004, under - bottom), 0.0, 1.0);
            vec3 dark = stoutColour(around, body, rise, cloud, time);
            vec3 cream = creamColour(vec2(around * 0.036, vOwn.y), stir);
            float big = bubbles(vec2(around * 0.036, vOwn.y) * 210.0);
            cream *= 1.0 - coarse * 0.5 * smoothstep(0.14, -0.02, big);
            // Tan where the one is still coming out of the other.
            cream *= mix(vec3(1.0), vec3(0.82, 0.68, 0.5), cloud * smoothstep(0.012, 0.0, rise - under));
            c = mix(dark, cream, smoothstep(edge - 0.0006, edge + 0.0008, rise));
            float facing = max(0.0, dot(normalize(vN), eye));
            c *= 0.5 + 0.5 * facing + 0.28 * max(0.0, dot(vN, lamp));
            // Ruby, where it is thin enough to see through.
            c += vec3(0.055, 0.006, 0.002) * pow(1.0 - facing, 3.0) * step(rise, edge);
          }
          gl_FragColor = vec4(c * 1.15, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const liquid = new THREE.Mesh(lathe(within, base, brim, true), this.stout);
    liquid.castShadow = true;
    const glass = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec3 vN;
        varying vec3 vWorld;
        varying float vHigh;
        void main() {
          vHigh = position.y;
          vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
          vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vN;
        varying vec3 vWorld;
        varying float vHigh;
        void main() {
          vec3 eye = normalize(cameraPosition - vWorld);
          vec3 n = normalize(vN);
          float facing = abs(dot(n, eye));
          float edge = pow(1.0 - facing, 3.0);
          // The windows and the lamps, in long streaks down the side of it.
          vec3 back = reflect(-eye, n);
          float a = atan(back.x, back.z);
          float streak = smoothstep(0.16, 0.05, abs(a - 0.55)) + 0.7 * smoothstep(0.1, 0.03, abs(a + 0.9))
            + 0.5 * smoothstep(0.07, 0.02, abs(a - 1.3));
          streak *= smoothstep(0.75, 0.2, abs(back.y));
          float foot = smoothstep(${(base + 0.002).toFixed(4)}, 0.0, vHigh);
          float lip = smoothstep(${(tall - 0.0022).toFixed(4)}, ${tall.toFixed(4)}, vHigh);
          float alpha = clamp(0.014 + 0.5 * edge + 0.42 * streak + 0.3 * foot + 0.35 * lip, 0.0, 0.9);
          vec3 c = mix(vec3(0.5, 0.52, 0.5), vec3(1.6, 1.55, 1.45), clamp(streak + lip * 0.5, 0.0, 1.0));
          gl_FragColor = vec4(c, alpha);
          #include <colorspace_fragment>
        }`,
    });
    const outer = new THREE.Mesh(
      lathe(y => outside(brand, y), 0, tall, false),
      glass,
    );
    outer.renderOrder = 3;
    const under = new THREE.Mesh(
      new THREE.CircleGeometry(outside(brand, 0), 40).rotateX(Math.PI / 2),
      glass,
    );
    under.renderOrder = 3;
    const map = canvas(512, 400, lettering[brand]);
    const [y0, y1] = brand === "murphys" ? [0.09, 0.133] : [0.086, 0.136];
    const patch = new THREE.CylinderGeometry(
      outside(brand, y1) + 0.0004,
      outside(brand, y0) + 0.0004,
      y1 - y0,
      24,
      1,
      true,
      -0.68,
      1.36,
    ).translate(0, (y0 + y1) / 2, 0);
    const badge = new THREE.Mesh(
      patch,
      new THREE.MeshBasicMaterial({map, transparent: true, depthWrite: false}),
    );
    badge.material.color.setScalar(0.85);
    badge.renderOrder = 4;
    this.group.add(liquid, outer, under, badge);
  }

  /** After the glass has been put where it is to be. */
  show(c: Contents, dt: number): void {
    this.group.updateWorldMatrix(true, false);
    const u = this.stout.uniforms;
    u.foot.value.setFromMatrixPosition(this.group.matrixWorld);
    u.own.value.copy(this.group.matrixWorld).invert();
    u.up.value
      .set(0, Math.cos(c.swing), Math.sin(c.swing))
      .transformDirection(
        this.group.parent?.matrixWorld ?? this.group.matrixWorld,
      );
    u.top.value = c.top;
    u.under.value = c.under;
    u.bottom.value = c.bottom;
    u.cloud.value = c.cloud;
    u.coarse.value = c.coarse;
    u.stir.value += (c.stir - u.stir.value) * (1 - Math.exp(-6 * dt));
    u.time.value += dt;
  }

  dispose(): void {
    this.group.traverse(o => {
      if (o instanceof THREE.Mesh) {
        (o.geometry as THREE.BufferGeometry).dispose();
      }
    });
  }
}
