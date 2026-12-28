import * as THREE from "three";
import {VIEW, WATER} from "../config";
import {SKY_GLSL, air} from "../render/air";
import {rng} from "../render/builder";
import {Grid} from "./mapData";
import {SHORE_GLSL} from "./shore";

export interface Sea {
  mesh: THREE.Mesh;
  /** Draws the scene upside down into what the sea shows. Call it before the
   *  scene itself is drawn. */
  reflect(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
  ): void;
}

/** The ground's heights as something a shader can look up. */
export function heightTexture(g: Grid): THREE.DataTexture {
  const texture = new THREE.DataTexture(
    g.h as Float32Array<ArrayBuffer>,
    g.width,
    g.height,
    THREE.RedFormat,
    THREE.FloatType,
  );
  texture.needsUpdate = true;
  return texture;
}

/** Shader source: the height of the ground at x, z — off the same two
 *  triangles to a square that the ground is drawn with, as `heightAt` is. */
export const GROUND_GLSL = (g: Grid): string => /* glsl */ `
uniform highp sampler2D groundHeights;
float groundAt(vec2 p) {
  vec2 f = clamp((p - vec2(${g.x0.toFixed(1)}, ${g.z0.toFixed(1)})) / ${g.cell.toFixed(1)}, vec2(0.0), vec2(${g.width - 1}.0, ${g.height - 1}.0) - 0.001);
  ivec2 i = ivec2(f);
  vec2 u = fract(f);
  float a = texelFetch(groundHeights, i, 0).r;
  float b = texelFetch(groundHeights, i + ivec2(0, 1), 0).r;
  float c = texelFetch(groundHeights, i + ivec2(1, 0), 0).r;
  float d = texelFetch(groundHeights, i + ivec2(1, 1), 0).r;
  return u.x + u.y <= 1.0
    ? a + (c - a) * u.x + (b - a) * u.y
    : d + (b - d) * (1.0 - u.x) + (c - d) * (1.0 - u.y);
}
`;

/**
 * The sea.
 *
 * The same idea as the lake in the frog game — the scene drawn upside down
 * and bent by ripples that move — with what a harbour needs on top: it is
 * clear at the edge and dark in the channel, it laps white along the shore,
 * and it goes to a sheen in the distance instead of a pattern.
 */
export function buildWater(
  ground: Grid,
  heights: THREE.DataTexture,
  shoreEdge: THREE.DataTexture,
  size: number,
): Sea {
  const target = new THREE.WebGLRenderTarget(size, size, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const {sunDir, sunColor, zenith, horizon, skyPower, time} = air;
  const project = new THREE.Matrix4();
  const material = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      sunDir,
      sunColor,
      zenith,
      horizon,
      skyPower,
      time,
      mirror: {value: target.texture},
      ripples: {value: ripples()},
      groundHeights: {value: heights},
      shoreEdge: {value: shoreEdge},
      project: {value: project},
      deep: {value: new THREE.Color(WATER.color)},
      shallow: {value: new THREE.Color(WATER.shallow)},
    },
    vertexShader: /* glsl */ `
      uniform mat4 project;
      varying vec4 inMirror;
      varying vec3 spot;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        spot = w.xyz;
        inMirror = project * w;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D mirror;
      uniform sampler2D ripples;
      uniform float time;
      uniform vec3 deep;
      uniform vec3 shallow;
      varying vec4 inMirror;
      varying vec3 spot;
      ${SKY_GLSL}
      ${GROUND_GLSL(ground)}
      ${SHORE_GLSL(ground)}
      vec2 lean(vec2 p, float size, vec2 going) {
        return texture2D(ripples, p / size + going * time).rg * 2.0 - 1.0;
      }
      void main() {
        vec3 toEye = cameraPosition - spot;
        float dist = length(toEye);
        toEye /= dist;
        bool mapped = spot.x > ${ground.x0.toFixed(1)} && spot.z > ${ground.z0.toFixed(1)}
          && spot.x < ${(ground.x0 + (ground.width - 1) * ground.cell).toFixed(1)}
          && spot.z < ${(ground.z0 + (ground.height - 1) * ground.cell).toFixed(1)};
        float depth = mapped ? max(0.0, -groundAt(spot.xz)) : 30.0;
        // At the foot of a wall it is deep straight away: the ground's own
        // height there is the top of the quay's.
        float wall = mapped ? inlandOf(spot.xz) : 15.0;
        if (wall < 0.6) depth = max(depth, 4.4);

        // Swell, waves and ripples. Each is let go as it gets too small to
        // see, before it can turn to glitter.
        float near = exp(-dist / 90.0);
        float mid = exp(-dist / 480.0);
        vec2 n = lean(spot.xz, 61.0, vec2(0.006, 0.004)) * 0.34 * (0.25 + 0.75 * mid)
          + lean(spot.zx, 23.0, vec2(-0.012, 0.009)) * 0.36 * mid
          + lean(spot.xz, 7.3, vec2(0.031, -0.022)) * 0.3 * near
          + lean(spot.zx, 2.6, vec2(0.05, 0.061)) * 0.22 * near * near;
        // Gusts roughen some patches and leave others slick.
        float gust = 0.45 + 0.75 * smoothstep(-0.35, 0.5, lean(spot.xz, 460.0, vec2(0.0016, 0.001)).x);
        n *= ${WATER.roughness.toFixed(2)} * gust;
        n *= mix(0.35, 1.0, smoothstep(0.0, 1.6, depth));
        vec3 up = normalize(vec3(n.x, 1.0, n.y));

        float facing = max(dot(up, toEye), 0.0);
        float shine = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
        // Seen nearly edge on, the slopes of the waves that face you are the
        // ones that count, so it never becomes a perfect mirror.
        shine = min(shine, 0.72);

        vec2 uv = inMirror.xy / inMirror.w;
        vec2 bend = up.xz * (0.055 + 0.5 / (1.0 + dist * 0.12));
        vec3 back = textureLod(mirror, clamp(uv + bend * vec2(1.0, 0.6), 0.002, 0.998), log2(1.0 + dist * 0.012)).rgb;

        // Looking down into it.
        float murk = 1.0 - exp(-depth * ${WATER.murk.toFixed(2)});
        float light = 0.35 + 0.65 * max(0.0, sunDir.y);
        vec3 body = mix(shallow, deep, smoothstep(0.0, 5.0, depth)) * skyPower * light * 1.9;
        // Green light through the thin tops of the waves.
        body += shallow * max(0.0, dot(up.xz, -sunDir.xz)) * 0.55;

        vec3 h = normalize(toEye + sunDir);
        float tight = mix(1400.0, 260.0, smoothstep(0.0, 900.0, dist));
        float glint = pow(max(dot(up, h), 0.0), tight) * tight * 0.035;
        vec3 c = mix(body, back, shine) + sunColor * glint * 0.75;
        float alpha = max(murk, shine);

        // Where it meets the land.
        float lap = sin(depth * 9.0 - time * 1.1 + lean(spot.xz, 17.0, vec2(0.004)).x * 5.0);
        float froth = max(smoothstep(0.5, 0.0, depth), wall < 0.6 ? 0.7 * smoothstep(-0.8, -0.1, wall) : 0.0) * smoothstep(0.25, 0.95, lap * 0.5 + 0.5 + lean(spot.xz, 3.1, vec2(0.02, 0.013)).y * 0.7);
        froth *= mapped ? 1.0 : 0.0;
        c = mix(c, vec3(0.85, 0.9, 0.92) * (0.6 + sunDir.y), froth * 0.55);
        alpha = max(alpha, froth * 0.6);
        gl_FragColor = vec4(c, clamp(alpha + smoothstep(120.0, 700.0, dist), 0.0, 1.0));
      }`,
  });
  const span = VIEW.far * 1.6;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(span, span).rotateX(-Math.PI / 2),
    material,
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;

  // Whether any of the sea could be seen, the last time anyone asked: down in
  // a street there is none, and nothing to draw a reflection for. The graphics
  // card is asked how much of it was not behind something, and answers a frame
  // or two later.
  let seen = true;
  let asked: WebGLQuery | null = null;
  let asking = false;
  let counting = false;
  mesh.onBeforeRender = renderer => {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    asked ??= gl.createQuery();
    if (!asked) {
      return;
    }
    if (asking) {
      if (!gl.getQueryParameter(asked, gl.QUERY_RESULT_AVAILABLE)) {
        return;
      }
      seen = Boolean(gl.getQueryParameter(asked, gl.QUERY_RESULT));
    }
    gl.beginQuery(gl.ANY_SAMPLES_PASSED, asked);
    asking = true;
    counting = true;
  };
  mesh.onAfterRender = renderer => {
    if (counting) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      gl.endQuery(gl.ANY_SAMPLES_PASSED);
      counting = false;
    }
  };

  let since = Infinity;
  const lastAt = new THREE.Vector3(1e9, 0, 0);
  const lastTurn = new THREE.Quaternion();
  const mirror = new THREE.PerspectiveCamera();
  const look = new THREE.Vector3();
  const plane = new THREE.Plane();
  const clip = new THREE.Vector4();
  const q = new THREE.Vector4();
  const halve = new THREE.Matrix4().set(
    0.5,
    0,
    0,
    0.5,
    0,
    0.5,
    0,
    0.5,
    0,
    0,
    0.5,
    0.5,
    0,
    0,
    0,
    1,
  );
  return {
    mesh,
    reflect(renderer, scene, camera) {
      camera.updateMatrixWorld();
      since++;
      const jumped = camera.position.distanceTo(lastAt) > WATER.reflectJump;
      const still =
        camera.position.equals(lastAt) && camera.quaternion.equals(lastTurn);
      const every = still ? WATER.reflectStillEvery : WATER.reflectEvery;
      if (!jumped && (!seen || since < every)) {
        return;
      }
      since = 0;
      lastAt.copy(camera.position);
      lastTurn.copy(camera.quaternion);
      camera.getWorldDirection(look);
      mirror.position.set(
        camera.position.x,
        -camera.position.y,
        camera.position.z,
      );
      mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      mirror.up.y *= -1;
      mirror.lookAt(
        mirror.position.x + look.x,
        mirror.position.y - look.y,
        mirror.position.z + look.z,
      );
      mirror.near = camera.near;
      mirror.far = camera.far;
      mirror.updateMatrixWorld();
      mirror.projectionMatrix.copy(camera.projectionMatrix);
      mirror.projectionMatrix.elements[0] /= WATER.reflectWider;
      mirror.projectionMatrix.elements[5] /= WATER.reflectWider;
      project
        .copy(halve)
        .multiply(mirror.projectionMatrix)
        .multiply(mirror.matrixWorldInverse);

      // Cut off everything below the surface, or the harbour bed would be in
      // the way: the near face of the view is tipped to lie along the water.
      plane
        .setFromNormalAndCoplanarPoint(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(0, 0, 0),
        )
        .applyMatrix4(mirror.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const p = mirror.projectionMatrix.elements;
      q.set(
        (Math.sign(clip.x) + p[8]) / p[0],
        (Math.sign(clip.y) + p[9]) / p[5],
        -1,
        (1 + p[10]) / p[14],
      );
      clip.multiplyScalar(2 / clip.dot(q));
      p[2] = clip.x;
      p[6] = clip.y;
      p[10] = clip.z + 1;
      p[14] = clip.w;

      mesh.visible = false;
      renderer.setRenderTarget(target);
      // The shadows are drawn once each time they are asked for, by whichever
      // picture comes first and with only what that one can see. This one
      // sees no trees (UNREFLECTED), so it must leave them for the real one:
      // or trees go in and out of the shade as you fly.
      const {shadowMap} = renderer;
      shadowMap.autoUpdate = false;
      renderer.render(scene, mirror);
      shadowMap.autoUpdate = true;
      renderer.setRenderTarget(null);
      mesh.visible = true;
    },
  };
}

/**
 * The ripples the water is bent by, made here rather than loaded: a tile of
 * waves whose slopes are worked out exactly and stored as normals. Every
 * wave goes round the tile a whole number of times, so it repeats across the
 * harbour without a seam. (The frog game's, unchanged.)
 */
function ripples(): THREE.DataTexture {
  const size = 256;
  const random = rng(4242);
  const waves: Array<{kx: number; ky: number; a: number; p: number}> = [];
  for (let i = 0; i < 28; i++) {
    let kx = 0;
    let ky = 0;
    while (kx === 0 && ky === 0) {
      kx = Math.round((random() * 2 - 1) * 9);
      ky = Math.round((random() * 2 - 1) * 9);
    }
    waves.push({kx, ky, a: 1 / Math.hypot(kx, ky), p: random() * 6.28});
  }
  const data = new Uint8Array(size * size * 4);
  const tau = (2 * Math.PI) / size;
  const n = new THREE.Vector3();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let dx = 0;
      let dy = 0;
      for (const w of waves) {
        const c = Math.cos((w.kx * x + w.ky * y) * tau + w.p) * w.a;
        dx += c * w.kx;
        dy += c * w.ky;
      }
      n.set(-dx * 0.35, -dy * 0.35, 1).normalize();
      const k = (y * size + x) * 4;
      data[k] = (n.x * 0.5 + 0.5) * 255;
      data[k + 1] = (n.y * 0.5 + 0.5) * 255;
      data[k + 2] = (n.z * 0.5 + 0.5) * 255;
      data[k + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
