import * as THREE from "three";
import {PUB} from "../config";
import {STOUT_GLSL} from "./pint";

// The whole screen as a pint glass, for tipping up and drinking. Whichever way
// the device is held the stout stays level, and once the edge that was at the top
// is under it, out it goes.

/** Which way is up, as the device has it: x across, y up it and z out of the
 *  glass. */
export class Tilt {
  readonly up = new THREE.Vector3(0, 1, 0);
  live = false;
  private heard: ((ok: boolean) => void) | null = null;

  /** Has to be asked from inside a tap, or an iPhone will not. False if there is
   *  nothing in there to tell. */
  async start(): Promise<boolean> {
    if (this.live) {
      return true;
    }
    if (typeof DeviceOrientationEvent === "undefined") {
      return false;
    }
    const ask = (
      DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<string>;
      }
    ).requestPermission;
    if (ask) {
      try {
        if ((await ask.call(DeviceOrientationEvent)) !== "granted") {
          return false;
        }
      } catch {
        return false;
      }
    }
    window.addEventListener("deviceorientation", this.onTurn);
    // A laptop has the event, and never sends one with anything in it.
    this.live = await new Promise<boolean>(done => {
      this.heard = done;
      setTimeout(() => done(false), 900);
    });
    if (!this.live) {
      this.stop();
    }
    return this.live;
  }

  stop(): void {
    window.removeEventListener("deviceorientation", this.onTurn);
    this.live = false;
  }

  private onTurn = ({beta, gamma}: DeviceOrientationEvent): void => {
    if (beta === null || gamma === null) {
      return;
    }
    const b = THREE.MathUtils.degToRad(beta);
    const g = THREE.MathUtils.degToRad(gamma);
    this.up.set(
      -Math.cos(b) * Math.sin(g),
      Math.sin(b),
      Math.cos(b) * Math.cos(g),
    );
    this.heard?.(true);
    this.heard = null;
  };
}

// The old way of asking comes first. An iPad counts the new one from lying on its
// side, and says how it is tilted from standing up: a quarter turn out, so every
// pint was poured down the side of the screen.
const angleNow = (): number =>
  THREE.MathUtils.degToRad(
    (window as unknown as {orientation?: number}).orientation ??
      screen.orientation?.angle ??
      0,
  );

const between = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

const MANY = 44;

export class Drinking {
  /** What is left, and whether any is going down just now. */
  left = 1;
  gulping = false;
  /** Seconds since any was drunk. */
  idle = 0;
  /** How far they have tipped it with a finger: over to the side, and towards
   *  them, radians. */
  private readonly byHand = {lean: 0, nod: 0};
  /** How the device was held to begin with, which is what counts as upright. */
  private lean0: number | null = null;
  private nod0 = 0;
  private ready = 0;
  private near = 0;
  private readonly scene = new THREE.Scene();
  private readonly lens = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly glass: THREE.ShaderMaterial;
  private readonly along = new Float32Array(MANY * MANY);
  private turn0 = 0;
  private wide = 1;
  private tall = 1;
  private lean = 0;
  private swing = 0;
  private wave = 0;
  private lace = 0;
  private head = 0.09;

  constructor() {
    this.glass = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        half_: {value: new THREE.Vector2(1, 1)},
        turned: {value: 0},
        up: {value: new THREE.Vector2(0, 1)},
        top: {value: 0},
        thick: {value: 0.1},
        lace: {value: 0},
        wave: {value: 0},
        time: {value: 0},
      },
      vertexShader: /* glsl */ `
        varying vec2 vAt;
        void main() {
          vAt = position.xy;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vAt;
        uniform vec2 half_, up;
        uniform float turned, top, thick, lace, wave, time;
        ${STOUT_GLSL}
        void main() {
          // Where this is on the glass, however the picture has been turned.
          float c0 = cos(turned), s0 = sin(turned);
          vec2 seen = vAt * (abs(s0) > 0.7 ? half_.yx : half_);
          vec2 p = vec2(seen.x * c0 + seen.y * s0, -seen.x * s0 + seen.y * c0);
          float high = dot(p, up);
          float across = dot(p, vec2(up.y, -up.x));
          float surface = top + wave * (0.05 * sin(across * 4.2 + time * 7.0) + 0.02 * sin(across * 11.0 - time * 9.0))
            + 0.003 * sin(across * 9.0 + time * 1.3);
          vec3 c;
          if (high > surface) {
            // The pub, through the empty part of the glass.
            float warm = smoothstep(-1.0, 1.0, p.y);
            c = mix(vec3(0.16, 0.075, 0.035), vec3(0.42, 0.25, 0.12), warm);
            for (int k = 0; k < 6; k++) {
              float n = float(k);
              vec2 at = vec2(hash(vec2(n, 3.0)) * 2.0 - 1.0, hash(vec2(n, 8.0)) * 1.8 - 0.7) * half_;
              c += vec3(0.5, 0.33, 0.14) * smoothstep(0.17, 0.12, length(p - at)) * 0.35;
            }
            // The rings it leaves behind on the way down.
            float cling = noise(p * vec2(9.0, 26.0)) * 0.6 + noise(p * vec2(30.0, 60.0)) * 0.4;
            float ring = 0.5 + 0.5 * sin(p.y * 34.0 + 3.0 * noise(vec2(p.x * 4.0, 1.0)));
            float left_ = smoothstep(0.52, 0.66, cling * (0.72 + 0.5 * ring)) * smoothstep(lace, lace - 0.05, p.y);
            left_ = max(left_, 0.75 * smoothstep(surface + 0.07, surface, high));
            c = mix(c, creamColour(p * 0.05, 1.0) * 0.9, left_ * 0.8);
          } else {
            float edge = surface - thick + 0.012 * (noise(vec2(across * 7.0, time * 0.25)) - 0.5);
            if (high > edge) {
              c = creamColour(p * 0.045, 0.5);
              c *= 0.9 + 0.1 * smoothstep(surface - 0.02, surface, high);
              c = mix(c * vec3(0.72, 0.56, 0.4), c, smoothstep(edge, edge + 0.035, high));
            } else {
              // Black, with some of the head stirred into the top of it when it
              // has been thrown about.
              c = mix(vec3(0.007, 0.003, 0.002), stoutColour(across * 0.6, 0.9, high * 0.08, 0.5, time),
                0.03 + 0.6 * wave * smoothstep(edge - 0.5, edge, high));
              c += vec3(0.075, 0.009, 0.002) * smoothstep(0.55, 1.0, abs(p.x) / half_.x);
              // A few bubbles that are late.
              vec2 b = p * 26.0 + vec2(0.0, -time * 0.9);
              float dot_ = bubbles(b);
              c += vec3(0.2, 0.11, 0.05) * smoothstep(0.03, 0.0, dot_) * step(0.86, hash(floor(b)));
            }
          }
          // Round, so it is darker at the sides, with a streak of the window.
          float side = abs(p.x) / half_.x;
          c *= 1.0 - 0.5 * smoothstep(0.7, 1.0, side);
          c += vec3(0.8, 0.86, 0.9) * 0.16 * smoothstep(0.05, 0.0, abs(p.x / half_.x + 0.78)) * smoothstep(1.0, 0.5, abs(p.y));
          c += vec3(0.8, 0.86, 0.9) * 0.07 * smoothstep(0.03, 0.0, abs(p.x / half_.x - 0.86));
          // The thick glass at the foot of it.
          float foot = smoothstep(-half_.y + 0.09, -half_.y + 0.05, p.y);
          c = mix(c, vec3(0.2, 0.16, 0.13) + 0.25 * noise(p * vec2(6.0, 40.0)), foot * 0.8);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.glass);
    sheet.frustumCulled = false;
    this.scene.add(sheet);
  }

  /** A new one, with the top of it wherever the top of the screen is now. */
  fill(wide: number, tall: number, head: number): void {
    const {steady, least, ready} = PUB.drink;
    this.left = THREE.MathUtils.clamp(
      1 - ((wide / tall) * Math.tan(steady)) / 2,
      least,
      0.93,
    );
    this.ready = ready;
    this.lean0 = null;
    this.nod0 = this.near = this.idle = 0;
    this.byHand.lean = this.byHand.nod = 0;
    this.head = THREE.MathUtils.clamp(head * 0.9, 0.05, 0.4);
    this.turn0 = angleNow();
    this.wide = wide / tall;
    this.tall = 1;
    this.lean = this.swing = this.wave = 0;
    this.lace = -1;
  }

  /** A finger has moved this far, in screens: to a side tips it that way, and
   *  down brings the top of it towards them. */
  drag(x: number, y: number): void {
    const {drag} = PUB.drink;
    const {byHand} = this;
    byHand.lean = THREE.MathUtils.clamp(byHand.lean - x * drag, -1.3, 1.3);
    byHand.nod = THREE.MathUtils.clamp(byHand.nod + y * drag, 0, 1.5);
  }

  /** `held` is whether there is a finger on it: let go, it stands up again. */
  step(tilt: Tilt, held: boolean, dt: number): void {
    const D = PUB.drink;
    const {up} = tilt;
    const {byHand} = this;
    this.ready = Math.max(0, this.ready - dt);
    if (!held) {
      const stays = Math.exp(-dt * D.rights);
      byHand.lean *= stays;
      byHand.nod *= stays;
    }
    let to = byHand.lean;
    let nod = byHand.nod;
    if (tilt.live) {
      // As it is on the screen the way that was when they started.
      const [c, s] = [Math.cos(this.turn0), Math.sin(this.turn0)];
      const x = up.x * c - up.y * s;
      const y = up.x * s + up.y * c;
      // Lying flat there is no telling which way it leans.
      const tipped = Math.asin(THREE.MathUtils.clamp(-up.z, -1, 1));
      if (Math.hypot(x, y) > 0.3) {
        const leans = Math.atan2(x, y);
        if (this.lean0 === null || this.ready > 0) {
          this.lean0 = leans;
        }
        to += between(leans - this.lean0);
      }
      if (this.ready > 0) {
        this.nod0 = THREE.MathUtils.clamp(tipped, D.back[0], D.back[1]);
      }
      nod += Math.max(0, tipped - this.nod0);
    }
    const gap = between(to - this.lean);
    this.swing += (gap * D.swing * D.swing - this.swing * D.calms * 2) * dt;
    this.lean += this.swing * dt;
    this.wave = Math.max(
      this.wave * Math.exp(-dt * 1.4),
      Math.min(1, Math.abs(this.swing) * 0.22),
    );

    const [ux, uy] = [Math.sin(this.lean), Math.cos(this.lean)];
    const {along, wide, tall} = this;
    for (let i = 0; i < MANY; i++) {
      for (let j = 0; j < MANY; j++) {
        const x = (((i + 0.5) / MANY) * 2 - 1) * wide;
        const y = (((j + 0.5) / MANY) * 2 - 1) * tall;
        along[i * MANY + j] = x * ux + y * uy;
      }
    }
    along.sort();
    const lip = tall * uy - wide * Math.abs(ux);
    let room = 0;
    while (room < along.length && along[room] < lip) {
      room++;
    }
    // Or tipped up towards them, over the top edge.
    const over = Math.max(0, nod - D.nod);
    const nods = over < 1.45 ? Math.max(0, 1 - D.nods * Math.tan(over)) : 0;
    const runs = THREE.MathUtils.smoothstep(
      Math.abs(this.lean),
      D.runs[0],
      D.runs[1],
    );
    const holds = Math.min((room / along.length) * (1 - runs), nods);
    const spare = this.left - holds;
    this.gulping = spare > 0.002 && this.left > 0 && this.ready === 0;
    this.idle = this.gulping ? 0 : this.idle + dt;
    // Tipped towards them, it comes up the glass to meet them.
    const comes = THREE.MathUtils.smoothstep(
      nod,
      0,
      D.nod + Math.atan((1 - this.left) / D.nods),
    );
    this.near += (comes - this.near) * Math.min(1, dt * 8);
    if (this.gulping) {
      this.left = Math.max(
        0,
        this.left -
          // A sip to begin with, and more the further it is tipped.
          Math.min(spare, D.gulp * dt * (0.25 + Math.min(1, spare * 3))),
      );
      if (this.left < 0.012) {
        this.left = 0;
      }
    }
    const at = this.left * (along.length - 1);
    const low = Math.floor(at);
    let top =
      this.left === 0
        ? along[0] - 0.2
        : along[low] +
          (along[Math.min(along.length - 1, low + 1)] - along[low]) *
            (at - low);
    top +=
      Math.max(0, Math.min(0.3, lip - top)) *
      this.near *
      Math.min(1, this.left * 4);
    this.lace = Math.max(this.lace, Math.min(tall, top * uy));
    const u = this.glass.uniforms;
    u.half_.value.set(wide, tall);
    u.turned.value = angleNow() - this.turn0;
    u.up.value.set(ux, uy);
    u.top.value = Math.min(top, Math.max(lip + 0.03, top - 0.1));
    u.thick.value = Math.min(this.head * 2, this.left * 1.1);
    u.lace.value = this.lace;
    u.wave.value = this.wave;
    u.time.value += dt;
  }

  draw(renderer: THREE.WebGLRenderer): void {
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.lens);
  }
}
