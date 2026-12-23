import * as THREE from "three";
import {SPRINKLER} from "../config";
import {CANDLE_ROOM, CANDLES, SPRINKLERS, UPSTAIRS} from "../world/house";

const {rows, lanes, pipe} = SPRINKLERS;
const HEADS = rows.length * lanes.length;
/** Where the water leaves the pipe, above the floor. */
const TOP = pipe - 0.26;

/** Which lanes of each row are wet at each beat, over and over. */
const PATTERN: ReadonlyArray<(lane: number, beat: number) => boolean> = [
  // Every other one, and then the others.
  (lane, beat) => (lane + beat) % 2 === 0,
  // One dry gap, going from left to right.
  (lane, beat) => lane !== beat % 4,
  // All together, and then none.
  (_lane, beat) => beat % 2 === 0,
  // The gap again, coming back the other way.
  (lane, beat) => lane !== 3 - (beat % 4),
];

/** A cheap random number that is the same every time. */
const some = (n: number): number => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Candles that smoke, and the sprinklers that go off because of it.
 *
 * The water and the smoke are worked out by the graphics chip from the time
 * and nothing else, so a whole roomful is a few draw calls and no work for an
 * old iPad.
 */
export class Sprinklers {
  readonly group = new THREE.Group();
  onAlarm: () => void = () => {};
  onSpray: () => void = () => {};

  /** Seconds since the cat came in; less than nothing if it has not. */
  private since = -1;
  private beat = -1;
  /** How much each one is spraying, and how near it is to starting: 0 to 1. */
  private readonly on = new Array<number>(HEADS).fill(0);
  private readonly soon = new Array<number>(HEADS).fill(0);
  private readonly uniforms = {
    time: {value: 0},
    on: {value: this.on},
    soon: {value: this.soon},
    /** Pixels to a unit, one unit away. */
    scale: {value: 500},
  };
  private readonly flames: THREE.InstancedMesh;
  private readonly lamp: THREE.Mesh<
    THREE.SphereGeometry,
    THREE.MeshBasicMaterial
  >;

  constructor() {
    this.group.add(this.floor(), this.curtains(), this.drops(), this.smoke());

    const flame = new THREE.SphereGeometry(1, 10, 8);
    // Drawn up to a point.
    const p = flame.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const thin = y > 0 ? 1 - y * 0.75 : 1;
      p.setXYZ(i, p.getX(i) * thin, y > 0 ? y * 1.9 : y, p.getZ(i) * thin);
    }
    this.flames = new THREE.InstancedMesh(
      flame,
      new THREE.MeshBasicMaterial(),
      CANDLES.length * 2,
    );
    this.flames.frustumCulled = false;
    CANDLES.forEach((_, i) => {
      this.flames.setColorAt(i * 2, new THREE.Color(0xff9a2e));
      this.flames.setColorAt(i * 2 + 1, new THREE.Color(0xfff2a6));
    });

    this.lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 14, 10),
      new THREE.MeshBasicMaterial(),
    );
    this.lamp.position.set(0.4, UPSTAIRS + 5, -CANDLE_ROOM.d1 + 0.3);
    this.group.add(this.flames, this.lamp);
  }

  reset(): void {
    this.since = this.beat = -1;
    this.on.fill(0);
    this.soon.fill(0);
  }

  update(dt: number, catD: number): void {
    // Off again once the cat is well away, in either direction.
    if (catD < CANDLE_ROOM.d0 - 3 || catD > CANDLE_ROOM.d1 + 1) {
      if (this.since >= 0) {
        this.reset();
      }
      return;
    }
    if (this.since < 0) {
      if (catD < CANDLE_ROOM.d0 + 0.4) {
        return;
      }
      this.since = 0;
      this.onAlarm();
    }
    this.since += dt;
    const t = this.since - SPRINKLER.smoke;
    const beat = Math.floor(t / SPRINKLER.beat);
    const left = (beat + 1) * SPRINKLER.beat - t;
    if (beat !== this.beat && beat >= 0) {
      this.beat = beat;
      this.onSpray();
    }
    for (let i = 0; i < HEADS; i++) {
      const row = Math.floor(i / lanes.length);
      const lane = i % lanes.length;
      const now = beat >= 0 && PATTERN[row](lane, beat);
      const next = beat >= -1 && PATTERN[row](lane, beat + 1);
      const step = dt / SPRINKLER.tap;
      this.on[i] = Math.max(0, Math.min(1, this.on[i] + (now ? step : -step)));
      this.soon[i] = next && !now ? Math.max(0, 1 - left / SPRINKLER.warn) : 0;
    }
  }

  /** How fast the cat has to leave, and which way, if it is in the water; and
   *  nothing if it is dry. */
  wets(at: THREE.Vector3): number {
    for (let i = 0; i < HEADS; i++) {
      const dx = (at.x - lanes[i % lanes.length]) / SPRINKLER.wide;
      const dz = at.z + rows[Math.floor(i / lanes.length)];
      const dd = dz / SPRINKLER.deep;
      if (this.on[i] > 0.7 && dx * dx + dd * dd < 1) {
        const far = SPRINKLER.deep + SPRINKLER.clear - Math.abs(dz);
        return (dz < 0 ? -1 : 1) * far * SPRINKLER.leap;
      }
    }
    return 0;
  }

  render(time: number): void {
    if (!this.group.visible) {
      return;
    }
    // Small enough that a phone's idea of a number does not run out.
    this.uniforms.time.value = time % 600;
    const {since} = this;
    const lit = since >= 0 && Math.sin(since * 13) > 0;
    this.lamp.material.color.set(lit ? 0xff3322 : 0x5d1c17);

    const m = new THREE.Matrix4();
    CANDLES.forEach(({x, d, tall}, i) => {
      const f = 1 + Math.sin(time * 11 + i * 2.3) * 0.12;
      const lean = Math.sin(time * 5 + i) * 0.02;
      const y = UPSTAIRS + tall + 0.2;
      m.makeScale(0.1, 0.15 * f, 0.1).setPosition(x + lean, y, -d);
      this.flames.setMatrixAt(i * 2, m);
      // The hot middle, in front, or it would be hidden inside.
      m.makeScale(0.055, 0.085 * f, 0.055);
      m.setPosition(x + lean, y - 0.03, -d + 0.07);
      this.flames.setMatrixAt(i * 2 + 1, m);
    });
    this.flames.instanceMatrix.needsUpdate = true;
  }

  // ---- how it is drawn ----------------------------------------------------

  private material(vertex: string, fragment: string): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `uniform float time, scale;\nuniform float on[${HEADS}];\nuniform float soon[${HEADS}];\n${vertex}`,
      fragmentShader: `uniform float time;\n${fragment}`,
    });
  }

  /** One for each head, each knowing which it is. */
  private each(
    shape: (x: number, z: number) => THREE.BufferGeometry,
  ): THREE.BufferGeometry {
    const at: Array<number> = [];
    const uv: Array<number> = [];
    const head: Array<number> = [];
    for (let i = 0; i < HEADS; i++) {
      const geo = shape(
        lanes[i % lanes.length],
        -rows[Math.floor(i / lanes.length)],
      ).toNonIndexed();
      at.push(...(geo.attributes.position.array as Float32Array));
      uv.push(...(geo.attributes.uv.array as Float32Array));
      for (let n = 0; n < geo.attributes.position.count; n++) {
        head.push(i);
      }
    }
    const all = new THREE.BufferGeometry();
    all.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
    all.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    all.setAttribute("head", new THREE.Float32BufferAttribute(head, 1));
    return all;
  }

  /** Where the water lands: always there to be seen, flashing when it is
   *  about to, and all ripples when it does. */
  private floor(): THREE.Mesh {
    const geo = this.each((x, z) =>
      new THREE.PlaneGeometry(SPRINKLER.wide * 2, SPRINKLER.deep * 2)
        .rotateX(-Math.PI / 2)
        // Proud of the tiles and of the drain.
        .translate(x, UPSTAIRS + 0.05, z),
    );
    const mesh = new THREE.Mesh(
      geo,
      this.material(
        `attribute float head;
        varying vec2 vAt; varying float vOn, vSoon;
        void main() {
          vAt = uv * 2.0 - 1.0;
          vOn = on[int(head + 0.5)];
          vSoon = soon[int(head + 0.5)];
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
        `varying vec2 vAt; varying float vOn, vSoon;
        void main() {
          float r = length(vAt);
          if (r > 1.0) discard;
          float rim = smoothstep(0.88, 0.94, r);
          float flash = vSoon > 0.0 ? 0.55 + 0.45 * sin(time * 22.0) : 0.0;
          float ring = smoothstep(0.55, 1.0, sin(r * 22.0 - time * 16.0));
          float a = 0.16 + rim * 0.3 + flash * 0.4 + vOn * (0.3 + ring * 0.3);
          vec3 c = mix(vec3(0.12, 0.45, 0.75), vec3(0.85, 0.97, 1.0),
            max(ring * vOn, flash * 0.7));
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
      ),
    );
    mesh.renderOrder = 1;
    return mesh;
  }

  /** The sheet of falling water, which is what says "not this way". */
  private curtains(): THREE.Mesh {
    const geo = this.each((x, z) =>
      new THREE.CylinderGeometry(0.1, 1, TOP, 28, 8, true)
        .translate(0, TOP / 2, 0)
        .translate(0, UPSTAIRS, 0)
        .scale(SPRINKLER.wide * 0.94, 1, SPRINKLER.deep * 0.94)
        .translate(x, 0, z),
    );
    const mesh = new THREE.Mesh(
      geo,
      this.material(
        `attribute float head;
        varying vec2 vUv; varying float vOn, vNear;
        void main() {
          vUv = uv;
          vOn = on[int(head + 0.5)];
          vec4 eye = modelViewMatrix * vec4(position, 1.0);
          // Thinner close to, or there would be no seeing the cat through it.
          vNear = smoothstep(1.0, 6.0, -eye.z);
          gl_Position = projectionMatrix * eye;
        }`,
        `varying vec2 vUv; varying float vOn, vNear;
        void main() {
          // Down it comes; and the top runs dry first.
          if (vOn < 0.01 || 1.0 - vUv.y > vOn * 1.05) discard;
          float lane = floor(vUv.x * 46.0);
          float n = fract(sin(lane * 91.7) * 437.5);
          float run = fract(vUv.y * (1.5 + n) + time * (2.2 + n) + n);
          float streak = smoothstep(0.35, 1.0, run)
            * smoothstep(0.5, 0.1, abs(fract(vUv.x * 46.0) - 0.5));
          gl_FragColor = vec4(mix(vec3(0.35, 0.72, 0.95), vec3(1.0), streak),
            (0.13 + streak * 0.5) * vOn * vNear);
          #include <colorspace_fragment>
        }`,
      ),
    );
    mesh.renderOrder = 3;
    return mesh;
  }

  private points(
    count: number,
    put: (i: number) => [number, number, number, number],
    material: THREE.ShaderMaterial,
  ): THREE.Points {
    const at: Array<number> = [];
    const more: Array<number> = [];
    for (let i = 0; i < count; i++) {
      const [x, y, z, own] = put(i);
      at.push(x, y, z);
      more.push(own, some(i), some(i + 0.37), some(i + 0.71));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
    geo.setAttribute("own", new THREE.Float32BufferAttribute(more, 4));
    const points = new THREE.Points(geo, material);
    // The shader moves them, which its bounds know nothing about.
    points.frustumCulled = false;
    const size = new THREE.Vector2();
    points.onBeforeRender = (renderer, _scene, camera) => {
      renderer.getDrawingBufferSize(size);
      this.uniforms.scale.value =
        (size.y / 2) * camera.projectionMatrix.elements[5];
      // Three has already decided what to send by now, unless told.
      material.uniformsNeedUpdate = true;
    };
    return points;
  }

  /** Drops: a few falling from each before it starts, and splashes after. */
  private drops(): THREE.Points {
    const each = 26;
    const points = this.points(
      HEADS * each,
      i => {
        const head = Math.floor(i / each);
        return [
          lanes[head % lanes.length],
          UPSTAIRS,
          -rows[Math.floor(head / lanes.length)],
          head,
        ];
      },
      this.material(
        `attribute vec4 own;
        varying float vA;
        void main() {
          float o = on[int(own.x + 0.5)];
          float s = soon[int(own.x + 0.5)];
          vec3 p = position;
          float t = fract(time * 1.9 + own.y);
          float a = own.z * 6.2832;
          if (o > 0.05) {
            // Bouncing up off the floor, all over the wet.
            float r = sqrt(own.w) * 0.95;
            p.x += cos(a) * r * ${SPRINKLER.wide.toFixed(2)};
            p.z += sin(a) * r * ${SPRINKLER.deep.toFixed(2)};
            p.y += 0.08 + t * (1.0 - t) * (1.2 + own.w * 1.2);
            vA = o * (1.0 - t);
          } else {
            p.x += cos(a) * 0.12;
            p.z += sin(a) * 0.12;
            p.y += ${TOP.toFixed(2)} * (1.0 - t * t);
            vA = step(own.w, s * 0.5) * step(0.01, s);
          }
          vec4 eye = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * eye;
          gl_PointSize = vA > 0.0 ? 0.11 * scale / -eye.z : 0.0;
        }`,
        `varying float vA;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          if (r > 1.0 || vA <= 0.0) discard;
          gl_FragColor = vec4(0.8, 0.95, 1.0, vA * 0.9);
          #include <colorspace_fragment>
        }`,
      ),
    );
    points.renderOrder = 4;
    return points;
  }

  private smoke(): THREE.Points {
    const each = 20;
    const points = this.points(
      CANDLES.length * each,
      i => {
        const {x, d, tall} = CANDLES[Math.floor(i / each)];
        return [x, UPSTAIRS + tall + 0.45, -d, (i % each) / each];
      },
      this.material(
        `attribute vec4 own;
        varying float vA;
        void main() {
          // Up to the pipe, then along under it.
          float t = fract(time * 0.2 + own.x + own.y * 0.05);
          vec3 p = position;
          float high = ${(UPSTAIRS + pipe).toFixed(2)} - position.y;
          p.y += high * (1.0 - (1.0 - t) * (1.0 - t));
          float wave = sin(time * 1.3 + t * 7.0 + position.z) * 0.22 * t;
          p.x += wave - sign(position.x) * t * t * (0.6 + own.z * 1.6);
          p.z += (own.w - 0.5) * t * 1.8;
          vA = smoothstep(0.0, 0.08, t) * (1.0 - t * t) * 0.62;
          vec4 eye = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * eye;
          gl_PointSize = (0.3 + t * 1.3) * scale / -eye.z;
        }`,
        `varying float vA;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float a = vA * smoothstep(1.0, 0.1, r);
          if (a < 0.004) discard;
          gl_FragColor = vec4(vec3(0.2, 0.19, 0.23), a);
          #include <colorspace_fragment>
        }`,
      ),
    );
    points.renderOrder = 2;
    return points;
  }
}
