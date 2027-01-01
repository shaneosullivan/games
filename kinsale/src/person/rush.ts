import * as THREE from "three";
import {BLAST, DIVE, TREMOR} from "../config";
import {DAY, air} from "../render/air";
import {rng} from "../render/builder";
import type {Landing, Tremor} from "./person";

// What the air and the ground do when somebody comes down out of the sky: the
// wind that streaks past them on the way, and what flies up where they land.
// Both are moved about by the graphics card alone, and cost nothing when there
// is nothing to see.

const SQUARE = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];

/** A crowd of flat squares, each with some numbers of its own. */
function crowd(
  count: number,
  shader: {
    uniforms: Record<string, THREE.IUniform>;
    vertexShader: string;
    fragmentShader: string;
  },
): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> {
  const random = rng(4711);
  const geometry = new THREE.InstancedBufferGeometry();
  const corners = new Float32Array(18);
  for (let k = 0; k < 6; k++) {
    corners[k * 3] = SQUARE[k * 2];
    corners[k * 3 + 1] = SQUARE[k * 2 + 1];
  }
  geometry.setAttribute("position", new THREE.BufferAttribute(corners, 3));
  const own = (): THREE.InstancedBufferAttribute =>
    new THREE.InstancedBufferAttribute(
      Float32Array.from({length: count * 4}, random),
      4,
    );
  geometry.setAttribute("chance", own());
  geometry.setAttribute("luck", own());
  geometry.instanceCount = count;
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      ...shader,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  mesh.frustumCulled = false;
  mesh.visible = false;
  // After the water and the glass, which would otherwise be drawn over them.
  mesh.renderOrder = 20;
  return mesh;
}

export class Rush {
  readonly group = new THREE.Group();
  private readonly wind;
  private readonly puff;
  private readonly loose;
  private readonly at = new THREE.Vector3();
  private age = Infinity;

  constructor() {
    const {streaks, wide, tall, thin, bright} = DIVE.wind;
    this.wind = crowd(streaks, {
      uniforms: {
        skyPower: air.skyPower,
        middle: {value: new THREE.Vector3()},
        gone: {value: new THREE.Vector3()},
        along: {value: new THREE.Vector3(0, 1, 0)},
        stretch: {value: 0},
        size: {value: 1},
        strength: {value: 0},
      },
      vertexShader: /* glsl */ `
        attribute vec4 chance;
        uniform vec3 middle, gone, along;
        uniform float stretch, size, strength;
        varying float vShow;
        centroid varying vec2 vAt;
        void main() {
          // They hang in the air and it is the person who goes: so each stays
          // where it is, until it is left behind and turns up again ahead.
          vec3 box = vec3(${wide.toFixed(1)}, ${tall.toFixed(1)}, ${wide.toFixed(1)}) * size;
          vec3 from = chance.xyz * box - gone;
          vec3 off = mod(from, box) - box * 0.5;
          vec3 at = middle + off;
          vec3 out3 = at - cameraPosition;
          vec3 side = normalize(cross(along, out3) + vec3(1e-4, 0.0, 0.0));
          float near = length(off - along * dot(off, along)) / size;
          vShow = strength * (0.35 + 0.65 * chance.w)
            // None straight across them, and none that starts from nowhere.
            * smoothstep(0.7, 1.8, near)
            // Nor right in front of the camera, where one is a white bar.
            * smoothstep(1.5, 4.0, length(out3) / size)
            * smoothstep(0.5, 0.38, length(off.xz) / box.x)
            * smoothstep(0.5, 0.35, abs(off.y) / box.y);
          vAt = position.xy;
          at += side * position.x * ${thin.toFixed(3)} * size * (0.5 + chance.w);
          at += along * position.y * stretch * (0.6 + 0.8 * chance.w) * 0.5;
          gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float skyPower;
        varying float vShow;
        centroid varying vec2 vAt;
        void main() {
          // One is thinner than a dot on a phone, and the middle of the dot can
          // be outside it. Asked there these come to less than nothing, which
          // takes light away and draws a black line. So it is asked where the
          // streak is: "centroid"; and is never less than nothing.
          vec2 in2 = max(vec2(0.0), 1.0 - vAt * vAt);
          float a = vShow * in2.x * in2.y;
          gl_FragColor = vec4(vec3(${bright.toFixed(1)}) * skyPower * ${DAY}, a);
        }`,
    });

    const {bits, clouds, seconds} = DIVE.puff;
    this.puff = crowd(bits + clouds, {
      uniforms: {
        skyPower: air.skyPower,
        middle: {value: this.at},
        age: {value: 0},
        power: {value: 1},
        drawn: {value: 0},
        thick: {value: 0.2},
        // Whether what flies up is blades of grass, or drops of water; or
        // neither, and it is grit.
        blades: {value: 0},
        drops: {value: 0},
        cloud: {value: new THREE.Color()},
        bitA: {value: new THREE.Color()},
        bitB: {value: new THREE.Color()},
      },
      vertexShader: /* glsl */ `
        attribute vec4 chance;
        attribute vec4 luck;
        uniform vec3 middle, cloud, bitA, bitB;
        uniform float age, power, blades, drops, drawn, thick;
        varying vec4 vColor;
        varying vec2 vAt;
        varying float vSoft;
        varying float vHigh;
        void main() {
          float around = chance.x * 6.2832;
          vec3 away = vec3(cos(around), 0.0, sin(around));
          float life = ${seconds.toFixed(2)} * (0.55 + 0.45 * chance.y);
          float t = min(1.0, age / life);
          vec3 at = middle;
          vec2 p = position.xy;
          vAt = p;
          if (gl_InstanceID < ${clouds}) {
            // Rolling out along the ground, quick and then slow.
            // Most of it is in a ring, which leaves them to be seen.
            float ring = 1.0 - 0.6 * chance.z * chance.z;
            float far = 0.7 + (1.0 - exp(-4.5 * age)) * 3.4 * ring * power;
            float big = (0.25 + 0.4 * chance.w + 0.55 * sqrt(age)) * power;
            at.y += big * 0.5 + age * 0.5 * luck.x;
            float chases = drawn * step(0.6, luck.z);
            far = mix(far, 0.25 + 0.5 * chance.z + 0.5 * age, chases);
            at.y += chases * (0.2 + luck.w) * ${DIVE.puff.chase.toFixed(1)} * (1.0 - exp(-2.6 * age));
            at += away * far;
            vColor = vec4(cloud * (0.8 + 0.35 * luck.y), thick * (1.0 - t) * (1.0 - t) * smoothstep(0.0, 0.06, age));
            vSoft = 1.0;
            vec4 v = viewMatrix * vec4(at, 1.0);
            v.xy += p * big;
            // Over the ground: it fades away into it, and is not cut off.
            vHigh = (at.y - middle.y + (viewMatrix[1][0] * p.x + viewMatrix[1][1] * p.y) * big) / (big + 0.2);
            gl_Position = projectionMatrix * v;
            return;
          }
          vSoft = 0.0;
          vHigh = 1.0;
          float up = mix(2.2 + 3.8 * chance.z, 3.0 + 6.5 * chance.z, drops) * sqrt(power);
          float fast = mix(1.2 + 4.0 * chance.w, 0.6 + 2.6 * chance.w, drops) * power;
          // A blade of grass is light, and flutters down.
          float drag = mix(0.8, 2.6, blades);
          float slowed = (1.0 - exp(-drag * age)) / drag;
          float weight = mix(9.8, 5.0, blades);
          at += away * (0.25 + fast * slowed);
          at.y += max(0.03, up * slowed - 0.5 * weight * age * age + 0.05);
          float spin = luck.x * 6.28 + age * (luck.y - 0.5) * 16.0;
          vec2 shape = mix(vec2(0.022) + 0.03 * luck.z, vec2(0.017, 0.085 + 0.06 * luck.z), blades);
          shape = mix(shape, vec2(0.018 + 0.04 * luck.z), drops);
          p *= shape;
          p = vec2(p.x * cos(spin) - p.y * sin(spin), p.x * sin(spin) + p.y * cos(spin));
          vColor = vec4(mix(bitA, bitB, luck.w), 1.0 - smoothstep(0.75, 1.0, t));
          vec4 v = viewMatrix * vec4(at, 1.0);
          v.xy += p;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        uniform float skyPower;
        uniform float blades;
        varying vec4 vColor;
        varying vec2 vAt;
        varying float vSoft;
        varying float vHigh;
        void main() {
          float r = dot(vAt, vAt);
          float round = vSoft > 0.5 ? (1.0 - smoothstep(0.0, 1.0, r)) : max(blades, step(r, 1.0));
          float a = vColor.a * round * smoothstep(0.0, 0.5, vHigh);
          if (a < 0.01) discard;
          gl_FragColor = vec4(vColor.rgb * skyPower * ${DAY}, a);
        }`,
    });
    this.loose = crowd(TREMOR.bits, {
      uniforms: {
        skyPower: air.skyPower,
        middle: {value: new THREE.Vector3()},
        lean: {value: new THREE.Vector2()},
        time: {value: 0},
        power: {value: 0},
        blades: {value: 0},
        bitA: {value: new THREE.Color()},
        bitB: {value: new THREE.Color()},
      },
      vertexShader: /* glsl */ `
        attribute vec4 chance;
        attribute vec4 luck;
        uniform vec3 middle, bitA, bitB;
        uniform vec2 lean;
        uniform float time, power, blades;
        varying vec4 vColor;
        varying vec2 vAt;
        varying float vOdd;
        varying vec2 vTop;
        // Where one comes down, a little way from where it went up.
        vec2 lands(float n) {
          return fract(sin(vec2(n * 12.99 + luck.x * 78.2, n * 39.35 + luck.y * 11.1)) * 437.58) - 0.5;
        }
        void main() {
          // The nearest go first, and the rest as it spreads.
          float r = 0.45 + ${(TREMOR.far * 0.6).toFixed(2)} * chance.y * chance.y;
          float late = 0.1 + 0.55 * chance.y + 0.2 * luck.z;
          float goes = smoothstep(late, late + 0.3, power);
          float beat = time * mix(${TREMOR.slow.toFixed(2)}, ${TREMOR.quick.toFixed(2)}, sqrt(chance.z)) + chance.w;
          float n = floor(beat);
          float f = beat - n;
          float high = 9.8 / (2.0 * pow(mix(${TREMOR.slow.toFixed(2)}, ${TREMOR.quick.toFixed(2)}, sqrt(chance.z)), 2.0));
          float around = chance.x * 6.2832;
          vec2 off = vec2(cos(around), sin(around)) * r
            + mix(lands(n), lands(n + 1.0), f) * 0.3 * goes;
          float up = high * f * (1.0 - f) * goes;
          float size = mix(0.015 + 0.03 * luck.z * luck.z, 0.014, blades) * smoothstep(late - 0.1, late, power);
          vec3 at = middle + vec3(off.x, dot(off, lean) + up + size * 0.7, off.y);
          float spin = luck.x * 6.28 + (n + f * goes) * (luck.y - 0.5) * 9.0;
          vec2 p = position.xy * size * vec2(1.0, mix(0.6 + 0.4 * luck.w, 4.5 + 3.0 * luck.w, blades));
          vAt = position.xy;
          vOdd = luck.x * 6.28;
          vTop = vec2(sin(spin), cos(spin));
          vColor = vec4(mix(bitA, bitB, luck.w), 1.0);
          vec4 v = viewMatrix * vec4(at, 1.0);
          v.xy += vec2(p.x * cos(spin) - p.y * sin(spin), p.x * sin(spin) + p.y * cos(spin));
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        uniform float skyPower;
        uniform float blades;
        varying vec4 vColor;
        varying vec2 vAt;
        varying float vOdd;
        varying vec2 vTop;
        void main() {
          // A pebble is not quite round, and is darker underneath.
          float a = atan(vAt.y, vAt.x);
          float edge = 0.82 + 0.1 * sin(a * 3.0 + vOdd) + 0.08 * sin(a * 5.0 - vOdd);
          if (blades < 0.5 && length(vAt) > edge) discard;
          float lit = mix(0.75 + 0.4 * dot(vAt, vTop), 1.0, blades);
          gl_FragColor = vec4(vColor.rgb * lit * skyPower * ${DAY}, 1.0);
        }`,
    });
    this.group.add(this.wind, this.puff, this.loose);
  }

  /** What flies up where they come down; or where they go up from, which
   *  draws some of it up after them. */
  burst({at, on, power}: Landing, leaving: boolean): void {
    const u = this.puff.material.uniforms;
    const {light} = DIVE.puff;
    const look = DIVE.puff[on];
    this.at.copy(at);
    this.age = 0;
    u.power.value = power;
    u.drawn.value = leaving ? 1 : 0;
    u.blades.value = on === "grass" ? 1 : 0;
    u.drops.value = on === "water" ? 1 : 0;
    u.thick.value = leaving && on === "water" ? BLAST.cloud : look.thick;
    u.cloud.value.set(look.cloud).multiplyScalar(light);
    u.bitA.value.set(look.bits[0]).multiplyScalar(light);
    u.bitB.value.set(look.bits[1]).multiplyScalar(light);
  }

  /** What is loose on the ground jumps about on it. */
  stir({at, lean, on, power}: Tremor, dt: number): void {
    const u = this.loose.material.uniforms;
    this.loose.visible = power > 0;
    if (power === 0) {
      u.time.value = 0;
      return;
    }
    // Among so many, on a dark road, full light would look like popcorn.
    const light = DIVE.puff.light * TREMOR.dim;
    const bits = on === "grass" ? DIVE.puff.grass.bits : TREMOR.grit;
    u.middle.value.copy(at);
    u.lean.value.copy(lean);
    u.time.value += dt;
    u.power.value = power;
    u.blades.value = on === "grass" ? 1 : 0;
    u.bitA.value.set(bits[0]).multiplyScalar(light);
    u.bitB.value.set(bits[1]).multiplyScalar(light);
  }

  /** `middle` is the person and `velocity` how they are going, metres a
   *  second; `share` is how much wind there is, from 0 to 1, and `running`
   *  whether it is along the ground. */
  update(
    middle: THREE.Vector3,
    size: number,
    velocity: THREE.Vector3,
    share: number,
    running: boolean,
    dt: number,
  ): void {
    const u = this.wind.material.uniforms;
    this.wind.visible = share > 0.02;
    u.middle.value.copy(middle);
    const {wide, tall, near, longer} = DIVE.wind;
    const big = size * (running ? near : 1);
    u.size.value = big;
    const fast = velocity.length();
    if (fast > 1) {
      u.along.value.copy(velocity).divideScalar(fast);
    }
    // Kept small, as a graphics card is not exact about big numbers.
    const gone: THREE.Vector3 = u.gone.value;
    gone.addScaledVector(velocity, dt);
    gone.set(
      gone.x % (wide * big),
      gone.y % (tall * big),
      gone.z % (wide * big),
    );
    u.stretch.value = Math.min(
      (running ? wide : tall) * big * 0.4,
      fast * DIVE.wind.stretch * (running ? longer : 1),
    );
    u.strength.value = share * DIVE.wind.strength;

    this.age += dt;
    this.puff.visible = this.age < DIVE.puff.seconds;
    this.puff.material.uniforms.age.value = this.age;
  }
}
