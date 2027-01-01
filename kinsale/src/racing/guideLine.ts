import * as THREE from "three";
import {RACING} from "../config";
import {air} from "../render/air";
import type {Streets} from "../world/streets";
import {cornersOf} from "./paceNotes";
import type {Track} from "./track";

// The line of blue light down the middle of the road through a corner, and round
// the bales on a straight. It comes up ahead of a kart or a rally car that is
// getting near, runs along the way that it is to go, goes out behind it, and is
// gone once they are by.

const {guide: G} = RACING;

interface Lit {
  /** Where it is to be seen, metres from the line. */
  readonly from: number;
  readonly to: number;
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** How brightly it is lit, from 0 to 1. */
  bright: number;
}

export class GuideLine {
  readonly group = new THREE.Group();
  private readonly lit: Array<Lit> = [];
  private time = 0;

  constructor(
    private readonly track: Track,
    streets: Streets,
    private readonly floor: (x: number, z: number, y: number) => number,
  ) {
    const spans = cornersOf(track, streets)
      .filter(
        ({kind}) =>
          kind !== "bales" && (typeof kind === "string" || kind <= G.grade),
      )
      .map(({from, to}) => ({from: from - G.before, to: to + G.after}));
    for (const {s} of track.bales) {
      spans.push({from: s - G.bales.before, to: s + G.bales.after});
    }
    spans.sort((a, b) => a.from - b.from);
    // Those that run into each other are one line, as it is one way to go.
    const joined: typeof spans = [];
    for (const {from, to} of spans) {
      const last = joined[joined.length - 1];
      if (last && from < last.to) {
        last.to = Math.max(last.to, to);
      } else {
        joined.push({from, to});
      }
    }
    for (const span of joined) {
      const from = Math.max(0, span.from);
      const to = Math.min(track.long, span.to);
      const mesh = this.draw(from, to);
      this.group.add(mesh);
      this.lit.push({from, to, mesh, bright: 0});
    }
  }

  /** The middle of what road there is, so many metres round. */
  private middle(s: number): {x: number; z: number} {
    const {track} = this;
    const k = Math.round(s / track.step);
    let off = 0;
    for (let m = -G.eases; m <= G.eases; m++) {
      const i = track.wrap(k + m);
      if (track.baled[i] === 0) {
        const [left, right] = [track.room[0][i], track.room[1][i]];
        // Only aside for what stands in the road.
        off += Math.max(G.clear - right, Math.min(left - G.clear, 0));
      }
    }
    off /= 2 * G.eases + 1;
    // Over in good time for a bale, and back again after it.
    const {flat, swings} = G.bales;
    for (const bale of track.bales) {
      const far = Math.abs(bale.s - s);
      if (far < flat + swings) {
        const t = Math.min(1, (flat + swings - far) / swings);
        off += (this.by(bale) - off) * t * t * (3 - 2 * t);
      }
    }
    return track.at(s, off);
  }

  /** How far to the left it goes by a bale: through the middle of the gap, but
   *  no further from the bale than it need be. */
  private by({s, side}: Track["bales"][number]): number {
    const i = this.track.wrap(Math.round(s / this.track.step));
    const [left, right] = [this.track.room[0][i], this.track.room[1][i]];
    const middle = (left - right) / 2;
    const {past} = G.bales;
    return side === 0
      ? Math.max(middle, left - past)
      : Math.min(middle, past - right);
  }

  private draw(from: number, to: number): Lit["mesh"] {
    const n = Math.max(2, Math.ceil((to - from) / G.step));
    const at = new Float32Array((n + 1) * 9);
    const along = new Float32Array((n + 1) * 6);
    const index: Array<number> = [];
    for (let k = 0; k <= n; k++) {
      const s = from + ((to - from) * k) / n;
      const {x, z} = this.middle(s);
      const p = this.middle(s - 0.5);
      const q = this.middle(s + 0.5);
      const far = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      const ox = ((q.z - p.z) / far) * (G.wide / 2);
      const oz = (-(q.x - p.x) / far) * (G.wide / 2);
      [-1, 0, 1].forEach((side, m) => {
        const [px, pz] = [x + ox * side, z + oz * side];
        at.set([px, this.floor(px, pz, 1000) + G.high, pz], (k * 3 + m) * 3);
        along.set([s, side], (k * 3 + m) * 2);
      });
      if (k < n) {
        const a = k * 3;
        for (const b of [a, a + 1]) {
          index.push(b, b + 1, b + 3, b + 1, b + 4, b + 3);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(at, 3));
    g.setAttribute("along", new THREE.BufferAttribute(along, 2));
    g.setIndex(index);
    const mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        uniforms: {
          // It shines by itself, and is no brighter to an eye open wide.
          exposure: air.exposure,
          bright: {value: 0},
          time: {value: 0},
          gone: {value: 0},
          ends: {value: new THREE.Vector2(from, to)},
          colour: {value: new THREE.Color(G.colour)},
        },
        vertexShader: /* glsl */ `
          attribute vec2 along;
          varying vec2 vAlong;
          void main() {
            vAlong = along;
            gl_Position =
              projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform float bright;
          uniform float time;
          uniform float gone;
          uniform vec2 ends;
          uniform vec3 colour;
          varying vec2 vAlong;
          uniform float exposure;
          void main() {
            float s = vAlong.x;
            float off = abs(vAlong.y);
            float core = 1.0 - smoothstep(0.1, 0.24, off);
            float glow = pow(1.0 - off, 1.7);
            // Softly at both ends, and out as it is driven over.
            float much = bright
              * smoothstep(ends.x, ends.x + 5.0, s)
              * (1.0 - smoothstep(ends.y - 5.0, ends.y, s))
              * smoothstep(gone - 1.0, gone + 3.0, s);
            // It runs the way that they are to go.
            float runs = 0.5 + 0.5 * sin(s * ${G.waves.toFixed(2)} - time * ${G.runs.toFixed(2)});
            vec3 light = mix(colour, vec3(1.0), core * 0.4) * (1.15 + 0.6 * runs);
            float a = much * max(core * (0.85 + 0.15 * runs), glow * 0.75);
            if (a < 0.01) discard;
            gl_FragColor = vec4(light / exposure, a);
          }`,
      }),
    );
    mesh.visible = false;
    mesh.renderOrder = 2;
    return mesh;
  }

  /** `gone` is how far round they are and `v` how fast; or it is all to go out,
   *  if it is not `on`. */
  update(gone: number, v: number, on: boolean, dt: number): void {
    this.time += dt;
    const sees = Math.max(G.sees, v * G.early);
    for (const one of this.lit) {
      const {from, to, mesh} = one;
      const near = on && gone > from - sees && gone < to - 1;
      const rate = near ? G.comes : G.goes;
      one.bright += ((near ? 1 : 0) - one.bright) * (1 - Math.exp(-rate * dt));
      mesh.visible = one.bright > 0.01;
      if (mesh.visible) {
        const {uniforms} = mesh.material;
        uniforms.bright.value = one.bright;
        uniforms.time.value = this.time % 1000;
        uniforms.gone.value = gone;
      }
    }
  }
}
