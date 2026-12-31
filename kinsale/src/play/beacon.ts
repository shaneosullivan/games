import * as THREE from "three";
import {BEACON} from "../config";
import {air} from "../render/air";

// Where a double tap is taking them: a red spot on the ground, and a red light
// from it straight up into the sky, to be seen over the roofs from anywhere.

export class Beacon {
  readonly group = new THREE.Group();
  private readonly look = {show: {value: 0}, time: {value: 0}};

  constructor() {
    const {look} = this;
    const B = BEACON;
    const material = (vertex: string, fragment: string): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {...look, exposure: air.exposure},
        vertexShader: vertex,
        fragmentShader: `
          uniform float show;
          uniform float time;
          uniform float exposure;
          const vec3 red = vec3(${B.red.map(n => n.toFixed(3)).join(", ")});
          ${fragment}`,
      });
    // From far off both are drawn bigger than they are, or they would be too
    // thin to see from just where they are most wanted.
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1, 24, 24, true).translate(0, 0.5, 0),
      material(
        /* glsl */ `
        varying float high;
        varying vec3 out_;
        varying vec3 eye;
        void main() {
          // More of the slices near the ground.
          high = position.y * position.y;
          vec3 foot = modelMatrix[3].xyz;
          float far = distance(cameraPosition, foot);
          float wide = max(${B.beam.toFixed(3)}, far * ${B.beamFar.toFixed(4)});
          vec3 p = foot + vec3(position.x * wide, high * ${B.tall.toFixed(1)}, position.z * wide);
          out_ = normal;
          eye = cameraPosition - p;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
        /* glsl */ `
        varying float high;
        varying vec3 out_;
        varying vec3 eye;
        void main() {
          // Brightest down the middle, with no edge to it.
          float middle = abs(dot(normalize(out_.xz), normalize(eye.xz)));
          float a = pow(middle, 1.3) * (1.0 - smoothstep(0.35, 1.0, high));
          a *= 0.86 + 0.08 * sin(time * 5.0 - high * 90.0);
          gl_FragColor = vec4((red + vec3(0.3, 0.12, 0.1) * pow(middle, 16.0)) / exposure, a * show);
        }`,
      ),
    );
    const spot = new THREE.Mesh(
      new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2),
      material(
        /* glsl */ `
        varying vec2 at;
        void main() {
          at = position.xz;
          vec3 foot = modelMatrix[3].xyz;
          float far = distance(cameraPosition, foot);
          float wide = max(${B.spot.toFixed(3)}, far * ${B.spotFar.toFixed(4)});
          vec3 p = foot + vec3(position.x * wide, ${B.lift.toFixed(3)}, position.z * wide);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          // Toward the eye a little, so that a bump in the ground does not cut
          // a piece out of it.
          gl_Position.z -= 0.0006 * gl_Position.w;
        }`,
        /* glsl */ `
        varying vec2 at;
        void main() {
          float r = length(at);
          float dot_ = 1.0 - smoothstep(0.3, 0.36, r);
          // A ring that goes out from it, over and over.
          float t = fract(time * 0.8);
          float ring = smoothstep(0.1, 0.0, abs(r - mix(0.36, 0.92, t))) * (1.0 - t);
          gl_FragColor = vec4(red / exposure, max(dot_ * 0.92, ring * 0.85) * show);
        }`,
      ),
    );
    for (const mesh of [spot, beam]) {
      mesh.frustumCulled = false;
      mesh.renderOrder = 7;
      this.group.add(mesh);
    }
    this.group.visible = false;
  }

  /** `at` is where they are going, or null when they are not. */
  update(at: THREE.Vector3 | null, dt: number): void {
    const {show, time} = this.look;
    time.value += dt;
    if (at) {
      // Off to somewhere else, it goes out here and comes up there.
      if (this.group.position.distanceToSquared(at) > 0.01) {
        this.group.position.copy(at);
        show.value = 0;
      }
    }
    const step = dt / BEACON.fade;
    show.value = THREE.MathUtils.clamp(show.value + (at ? step : -step), 0, 1);
    this.group.visible = show.value > 0;
  }
}
