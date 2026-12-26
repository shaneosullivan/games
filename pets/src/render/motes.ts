import * as THREE from "three";

/** Everything that flies about: each is one square of a picture drawn below. */
export const MOTE = {mist: 0, bubble: 1, hair: 2, spark: 3, heart: 4} as const;
export type Mote = keyof typeof MOTE;

const MOST = 480;
const TILE = 64;

function sheet(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = TILE * 5;
  c.height = TILE;
  const g = c.getContext("2d")!;
  g.fillStyle = g.strokeStyle = "#fff";
  const m = TILE / 2;
  // A soft dab, not a perfect ball.
  g.beginPath();
  g.ellipse(m, m, 25, 22, 0.4, 0, 7);
  g.fill();
  g.globalAlpha = 0.45;
  g.beginPath();
  g.arc(TILE + m, m, 27, 0, 7);
  g.fill();
  g.globalAlpha = 1;
  g.lineWidth = 4;
  g.stroke();
  g.beginPath();
  g.ellipse(TILE + m - 9, m - 11, 7, 4.5, -0.7, 0, 7);
  g.fill();
  g.lineWidth = 6;
  g.lineCap = "round";
  for (const [x, bend] of [
    [22, 9],
    [32, -8],
    [42, 11],
  ]) {
    g.beginPath();
    g.moveTo(TILE * 2 + x, 10);
    g.quadraticCurveTo(TILE * 2 + x + bend, m, TILE * 2 + x, 54);
    g.stroke();
  }
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 9 : 30;
    const a = (i * Math.PI) / 4;
    g.lineTo(TILE * 3 + m + Math.sin(a) * r, m - Math.cos(a) * r);
  }
  g.fill();
  const h = TILE * 4 + m;
  g.beginPath();
  g.moveTo(h, 58);
  g.bezierCurveTo(h - 44, 28, h - 22, -4, h, 18);
  g.bezierCurveTo(h + 22, -4, h + 44, 28, h, 58);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  return tex;
}

export class Motes {
  readonly points: THREE.Points;
  private readonly pos = new Float32Array(MOST * 3);
  private readonly tint = new Float32Array(MOST * 4);
  /** Which picture, how big, how far round. */
  private readonly kind = new Float32Array(MOST * 3);
  private readonly vel = new Float32Array(MOST * 3);
  /** Seconds left, seconds it had, how it falls, how fast it turns. */
  private readonly life = new Float32Array(MOST * 4);
  private readonly floor = new Float32Array(MOST);
  private next = 0;
  private readonly mat: THREE.ShaderMaterial;

  constructor() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute("tint", new THREE.BufferAttribute(this.tint, 4));
    geo.setAttribute("kind", new THREE.BufferAttribute(this.kind, 3));
    this.mat = new THREE.ShaderMaterial({
      uniforms: {uSheet: {value: sheet()}, uTall: {value: 800}},
      vertexShader: /* glsl */ `
        attribute vec4 tint;
        attribute vec3 kind;
        uniform float uTall;
        varying vec4 vTint;
        varying vec3 vKind;
        void main() {
          vTint = tint;
          vKind = kind;
          vec4 at = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * at;
          gl_PointSize = tint.a <= 0.0 ? 0.0
            : kind.y * uTall * projectionMatrix[1][1] * 0.5 / -at.z;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uSheet;
        varying vec4 vTint;
        varying vec3 vKind;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float c = cos(vKind.z);
          float s = sin(vKind.z);
          p = clamp(mat2(c, s, -s, c) * p + 0.5, 0.02, 0.98);
          float a = texture2D(uSheet, vec2((p.x + vKind.x) / 5.0, p.y)).a;
          gl_FragColor = vec4(vTint.rgb, vTint.a * a);
          if (gl_FragColor.a < 0.02) discard;
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
  }

  /** How many dots tall the picture is, so sizes are in shop units. */
  resize(tall: number): void {
    this.mat.uniforms.uTall.value = tall;
  }

  add(
    kind: Mote,
    at: THREE.Vector3,
    go: THREE.Vector3,
    colour: THREE.Color,
    o: {
      size: number;
      life: number;
      fall?: number;
      loose?: number;
      floor?: number;
    },
  ): void {
    const i = this.next;
    this.next = (i + 1) % MOST;
    const loose = o.loose ?? 0;
    const any = (): number => (Math.random() - 0.5) * 2 * loose;
    go.toArray(this.vel, i * 3);
    at.toArray(this.pos, i * 3);
    for (let q = 0; q < 3; q++) {
      this.vel[i * 3 + q] += any();
    }
    this.tint.set([colour.r, colour.g, colour.b, 1], i * 4);
    const turned = kind === "hair" ? Math.random() * 6.3 : 0;
    this.kind.set(
      [MOTE[kind], o.size * (0.7 + Math.random() * 0.6), turned],
      i * 3,
    );
    const spin = kind === "hair" ? (Math.random() - 0.5) * 9 : 0;
    this.life.set([o.life, o.life, o.fall ?? 0, spin], i * 4);
    this.floor[i] = o.floor ?? -1;
  }

  update(dt: number): void {
    const {pos, vel, life, tint, kind, floor} = this;
    for (let i = 0; i < MOST; i++) {
      const l = i * 4;
      if (life[l] <= 0) {
        continue;
      }
      life[l] -= dt;
      const o = i * 3;
      vel[o + 1] -= life[l + 2] * dt;
      const drag = Math.exp(-dt * 1.6);
      if (pos[o + 1] <= floor[i] && vel[o + 1] < 0) {
        // It lands and lies there until it fades.
        vel[o] = vel[o + 1] = vel[o + 2] = 0;
        life[l + 3] = 0;
      }
      for (let q = 0; q < 3; q++) {
        vel[o + q] *= drag;
        pos[o + q] += vel[o + q] * dt;
      }
      kind[o + 2] += life[l + 3] * dt;
      tint[l + 3] =
        Math.max(0, Math.min(1, (life[l] / life[l + 1]) * 2.5)) * 0.9;
    }
    const {attributes} = this.points.geometry;
    attributes.position.needsUpdate = true;
    attributes.tint.needsUpdate = true;
    attributes.kind.needsUpdate = true;
  }
}
