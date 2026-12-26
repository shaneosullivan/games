import * as THREE from "three";

/**
 * Paints the finished picture over again, with a brush.
 *
 * For every dot it looks at four overlapping dabs of paint that it could be
 * the edge of, each stretched along whichever way the picture runs just there,
 * and takes its colour from the plainest of them. Small fiddly things melt
 * into strokes and big edges stay sharp, which is what a painter does.
 */
export class Brush {
  private readonly picture = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: 4,
  });
  /** Which way things run, kept small so that it comes out smooth. */
  private readonly grain = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
  });
  private readonly find: THREE.ShaderMaterial;
  private readonly paint: THREE.ShaderMaterial;
  private readonly sheet: THREE.Mesh;
  private readonly scene = new THREE.Scene();
  private readonly eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly size = new THREE.Vector2();

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    const vertexShader = /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`;
    this.find = new THREE.ShaderMaterial({
      uniforms: {uFrom: {value: null}, uDot: {value: new THREE.Vector2()}},
      vertexShader,
      fragmentShader: /* glsl */ `
        uniform sampler2D uFrom;
        uniform vec2 uDot;
        varying vec2 vUv;
        float lum(float x, float y) {
          vec3 c = texture2D(uFrom, vUv + vec2(x, y) * uDot * 2.0).rgb;
          return sqrt(clamp(dot(c, vec3(0.3, 0.59, 0.11)), 0.0, 4.0));
        }
        void main() {
          float a = lum(-1.0, -1.0), b = lum(0.0, -1.0), c = lum(1.0, -1.0);
          float d = lum(-1.0, 0.0), f = lum(1.0, 0.0);
          float g = lum(-1.0, 1.0), h = lum(0.0, 1.0), i = lum(1.0, 1.0);
          vec2 s = vec2(c + 2.0 * f + i - a - 2.0 * d - g, g + 2.0 * h + i - a - 2.0 * b - c);
          gl_FragColor = vec4(s.x * s.x, s.y * s.y, s.x * s.y, 1.0);
        }`,
      depthTest: false,
      toneMapped: false,
    });
    this.paint = new THREE.ShaderMaterial({
      defines: {STEPS: 4},
      uniforms: {
        uFrom: {value: this.picture.texture},
        uGrain: {value: this.grain.texture},
        uDot: {value: new THREE.Vector2()},
        uWide: {value: 5},
      },
      vertexShader,
      fragmentShader: /* glsl */ `
        uniform sampler2D uFrom;
        uniform sampler2D uGrain;
        uniform vec2 uDot;
        uniform float uWide;
        varying vec2 vUv;
        void main() {
          vec3 t = texture2D(uGrain, vUv).rgb;
          vec2 g = 2.5 / vec2(textureSize(uGrain, 0));
          t += texture2D(uGrain, vUv + vec2(g.x, g.y)).rgb;
          t += texture2D(uGrain, vUv + vec2(-g.x, g.y)).rgb;
          t += texture2D(uGrain, vUv + vec2(g.x, -g.y)).rgb;
          t += texture2D(uGrain, vUv - vec2(g.x, g.y)).rgb;
          float gap = sqrt((t.x - t.y) * (t.x - t.y) + 4.0 * t.z * t.z);
          float sure = gap / (t.x + t.y + 0.004);
          float turn = 0.5 * atan(2.0 * t.z, t.x - t.y + 1e-6);
          // Across the edge, then along it: a dab is long and thin there.
          vec2 across = vec2(cos(turn), sin(turn));
          vec2 along = vec2(-across.y, across.x);
          across *= uDot * uWide / (1.0 + 0.55 * sure);
          along *= uDot * uWide * (1.0 + 0.9 * sure);
          vec3 sum = vec3(0.0);
          float all = 0.0;
          for (int q = 0; q < 4; q++) {
            vec2 way = vec2(q == 0 || q == 3 ? 1.0 : -1.0, q < 2 ? 1.0 : -1.0);
            vec3 mean = vec3(0.0);
            vec3 square = vec3(0.0);
            for (int i = 0; i < STEPS; i++) {
              for (int j = 0; j < STEPS; j++) {
                vec2 p = (vec2(float(i), float(j)) + 0.25) / float(STEPS) * way;
                vec3 c = sqrt(clamp(texture2D(uFrom, vUv + across * p.x + along * p.y).rgb, 0.0, 4.0));
                mean += c;
                square += c * c;
              }
            }
            float n = float(STEPS * STEPS);
            mean /= n;
            vec3 v = abs(square / n - mean * mean);
            float plain = 1.0 / (1.0 + pow((v.r + v.g + v.b) * 900.0, 4.0));
            plain = max(plain, 1e-6);
            sum += mean * plain;
            all += plain;
          }
          vec3 c = sum / all;
          gl_FragColor = vec4(c * c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      depthTest: false,
    });
    this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.paint);
    this.sheet.frustumCulled = false;
    this.scene.add(this.sheet);
  }

  /** Fewer hairs in the brush, for a tablet that is struggling. */
  coarse(): void {
    this.paint.defines.STEPS = 3;
    this.paint.needsUpdate = true;
    this.picture.samples = 0;
    this.picture.dispose();
  }

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    const {renderer, size, picture, grain} = this;
    renderer.getDrawingBufferSize(size);
    if (picture.width !== size.x || picture.height !== size.y) {
      picture.setSize(size.x, size.y);
      grain.setSize(Math.ceil(size.x / 4), Math.ceil(size.y / 4));
      this.paint.uniforms.uDot.value.set(1 / size.x, 1 / size.y);
      this.find.uniforms.uDot.value.set(1 / size.x, 1 / size.y);
      // Strokes are as wide on any screen as they are on any other.
      this.paint.uniforms.uWide.value = Math.min(8, 1.6 + size.y / 300);
    }
    renderer.setRenderTarget(picture);
    renderer.render(scene, camera);
    this.find.uniforms.uFrom.value = picture.texture;
    this.sheet.material = this.find;
    renderer.setRenderTarget(grain);
    renderer.render(this.scene, this.eye);
    this.sheet.material = this.paint;
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.eye);
  }
}
