import * as THREE from "three";
import {CANNON, MARSH, SWIM, VIEW, WATER} from "../config";
import {
  DAY,
  HOLLOW_GLSL,
  SKY_GLSL,
  air,
  hollowed,
  splash,
  strokes,
  swept,
} from "../render/air";
import {rng} from "../render/builder";
import {Grid} from "./mapData";
import {SHORE_GLSL} from "./shore";

export interface Sea {
  mesh: THREE.Mesh;
  /** Draw the reflection this many times less often. */
  ease(times: number): void;
  /** Draws the scene upside down into what the sea shows. Call it before the
   *  scene itself is drawn. Whether it did: the last one may still do.
   *  `off` is how far away the nearest of the sea is, metres, and `ready` is
   *  called first if it is to be drawn. */
  reflect(
    renderer: THREE.WebGLRenderer,
    camera: THREE.PerspectiveCamera,
    off: number,
    ready: () => void,
    /** Draws it, as the camera it is given would. */
    draw: (mirror: THREE.PerspectiveCamera) => void,
  ): boolean;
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
  /** Dots across the reflection. With none the sea shines with the sky alone,
   *  which is worked out as it is drawn, and the town is not drawn twice. */
  size: number,
  /** How many times longer than usual each reflection is kept. */
  kept: number,
): Sea {
  const target =
    size > 0
      ? new THREE.WebGLRenderTarget(size, size, {
          type: THREE.HalfFloatType,
          generateMipmaps: true,
          minFilter: THREE.LinearMipmapLinearFilter,
        })
      : null;
  const {sunDir, sunColor, zenith, horizon, skyPower, dusk, stars, time} = air;
  const project = new THREE.Matrix4();
  /** The sea; or the round piece of it that is let in where somebody has just
   *  gone in, cut fine enough to bend. */
  const surface = (bends: boolean): THREE.ShaderMaterialParameters => ({
    transparent: true,
    defines: {
      ...(bends ? {BENDS: ""} : {}),
      ...(target ? {MIRRORED: ""} : {}),
    },
    uniforms: {
      sunDir,
      sunColor,
      zenith,
      horizon,
      skyPower,
      dusk,
      stars,
      time,
      mirror: {value: target?.texture ?? null},
      ripples: {value: ripples()},
      splash,
      hollowed,
      swept,
      strokes,
      groundHeights: {value: heights},
      shoreEdge: {value: shoreEdge},
      project: {value: project},
      deep: {value: new THREE.Color(WATER.color)},
      brown: {value: new THREE.Color(MARSH.water)},
      shallow: {value: new THREE.Color(WATER.shallow)},
    },
    vertexShader: /* glsl */ `
      uniform mat4 project;
      varying vec4 inMirror;
      varying vec3 spot;
      varying vec2 slope;
      uniform vec4 splash;
      ${HOLLOW_GLSL}
      void main() {
        slope = vec2(0.0);
        #ifdef BENDS
          vec4 w = vec4(position.x + splash.x, 0.0, position.z + splash.y, 1.0);
          inMirror = project * w;
          float r = length(position.xz);
          w.y = hollowHeight(r);
          float rise = (hollowHeight(r + 0.04) - hollowHeight(max(0.0, r - 0.04))) / 0.08;
          slope = position.xz / max(r, 0.05) * clamp(rise, -2.5, 2.5);
        #else
          vec4 w = modelMatrix * vec4(position, 1.0);
          inMirror = project * w;
        #endif
        spot = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D mirror;
      uniform sampler2D ripples;
      uniform float time;
      uniform vec4 splash;
      uniform vec4 hollowed;
      uniform float swept;
      uniform vec4 strokes[${SWIM.rings}];
      uniform vec3 deep;
      uniform vec3 shallow;
      uniform vec3 brown;
      varying vec4 inMirror;
      varying vec3 spot;
      varying vec2 slope;
      uniform float stars;
      ${SKY_GLSL}
      ${GROUND_GLSL(ground)}
      ${SHORE_GLSL(ground)}
      vec2 lean(vec2 p, float size, vec2 going) {
        return texture2D(ripples, p / size + going * time).rg * 2.0 - 1.0;
      }
      void main() {
        // Each leaves a gap that the other fills.
        bool inside = splash.z < ${CANNON.hollow.lasts.toFixed(1)}
          && distance(spot.xz, splash.xy) < ${(CANNON.hollow.reach * 0.98).toFixed(2)};
        #ifdef BENDS
          if (!inside) discard;
        #else
          if (inside) discard;
        #endif
        vec3 toEye = cameraPosition - spot;
        float dist = length(toEye);
        toEye /= dist;
        bool mapped = spot.x > ${ground.x0.toFixed(1)} && spot.z > ${ground.z0.toFixed(1)}
          && spot.x < ${(ground.x0 + (ground.width - 1) * ground.cell).toFixed(1)}
          && spot.z < ${(ground.z0 + (ground.height - 1) * ground.cell).toFixed(1)};
        float depth = mapped ? max(0.0, -groundAt(spot.xz)) : 30.0;
        // At the foot of a wall it is deep straight away: the ground's own
        // height there is the top of the quay's.
        vec2 edge = mapped ? shoreAt(spot.xz) : vec2(15.0, 0.0);
        float wall = edge.x;
        // Past the end of one it comes back to the bottom that is drawn there,
        // but not at the very edge of the land, which would be dark.
        float walled = edge.y < 1.0 ? edge.y * smoothstep(0.0, 0.8, depth) : step(wall, 0.6);
        depth = mix(depth, max(depth, ${WATER.wallDeep.toFixed(1)}), walled);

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
        // Rings going out from a splash, and the froth it leaves.
        float foam = 0.0;
        if (splash.z < 14.0) {
          vec2 off = spot.xz - splash.xy;
          float r = length(off);
          float behind = splash.z * ${CANNON.ring.speed.toFixed(1)} - r;
          float ring = splash.w * exp(-r / ${CANNON.ring.far.toFixed(1)}) * smoothstep(0.0, 1.5, behind) * exp(-max(behind, 0.0) * 0.07 - splash.z * 0.12);
          float turn = behind * ${(6.2832 / CANNON.ring.apart).toFixed(3)};
          // Its waves stay in sight from high up, where the rest have gone.
          n += off / max(r, 0.5) * cos(turn) * ring * ${CANNON.ring.steep.toFixed(2)} * smoothstep(0.0, 2.0, r);
          float lumpy = lean(spot.xz, 5.3, vec2(0.02, 0.013)).x * 0.5 + lean(spot.zx, 1.7, vec2(-0.03, 0.02)).y * 0.5;
          // Smaller holes in it, and more of them as it breaks up.
          float lace = lean(spot.xz, 0.83, vec2(0.02, -0.03)).x + lean(spot.zx, 0.37, vec2(-0.02, 0.03)).y;
          lumpy += lace * (0.17 + 0.07 * splash.z);
          float wide = splash.w * (1.6 + 2.4 * sqrt(splash.z));
          foam = smoothstep(wide, wide * 0.5, r + lumpy * 1.8) * smoothstep(0.05, 0.75, lumpy + 0.5 - 0.12 * splash.z - splash.z * ${(1.5 / CANNON.ring.froth).toFixed(3)});
          foam = max(foam, 0.6 * smoothstep(0.75, 1.0, sin(turn)) * smoothstep(0.35, 0.9, ring) * smoothstep(-0.3, 0.3, lumpy));
          // Blown out of a hollow that was pressed down, until that shuts.
          float clear = swept * (1.0 - smoothstep(hollowed.z * 0.8, hollowed.z * 1.2, splash.z));
          foam *= mix(1.0, smoothstep(0.75, 1.25, r / hollowed.y), clear);
        }
        // And the small ones from somebody swimming, which are lost in the rest
        // from any way off.
        if (dist < 60.0) {
          for (int i = 0; i < ${SWIM.rings}; i++) {
            vec4 s = strokes[i];
            float left = 1.0 - s.z / ${SWIM.lasts.toFixed(2)};
            vec2 off = spot.xz - s.xy;
            float r = length(off);
            if (left > 0.0 && r < ${(SWIM.lasts * SWIM.speed + 1.5).toFixed(2)}) {
              float past = s.z * ${SWIM.speed.toFixed(2)} + 0.3 - r;
              float ring = s.w * left * exp(-past * past * 2.6) / (0.7 + r * 0.35);
              float turn = past * ${(6.2832 / SWIM.apart).toFixed(3)};
              n += off / max(r, 0.2) * cos(turn) * ring * ${SWIM.steep.toFixed(2)};
              // White only here and there along the top of one.
              foam = max(foam, 0.16 * ring * smoothstep(0.5, 1.0, sin(turn)) * smoothstep(-0.1, 0.5, lean(spot.xz, 1.3, vec2(0.02, -0.03)).x));
            }
          }
        }
        n -= slope;
        vec3 up = normalize(vec3(n.x, 1.0, n.y));

        float facing = max(dot(up, toEye), 0.0);
        float shine = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
        // Seen nearly edge on, the slopes of the waves that face you are the
        // ones that count, so it never becomes a perfect mirror.
        shine = min(shine, 0.72);

        #ifdef MIRRORED
        vec2 uv = inMirror.xy / inMirror.w;
        vec2 bend = up.xz * (0.055 + 0.5 / (1.0 + dist * 0.12));
        vec3 back = textureLod(mirror, clamp(uv + bend * vec2(1.0, 0.6), 0.002, 0.998), log2(1.0 + dist * 0.012)).rgb;
        #else
        vec3 off = reflect(-toEye, up);
        vec3 back = skyColor(normalize(vec3(off.x, abs(off.y), off.z)));
        #endif

        // Looking down into it.
        float light = 0.35 + 0.65 * max(0.0, sunDir.y);
        // The lagoon behind the causeway: brown over its mud, and no surf.
        float still = step(${MARSH.box[0]}.0, spot.x) * step(${MARSH.box[1]}.0, spot.z)
          * step(spot.x, ${MARSH.box[2]}.0)
          * step(spot.z - ${MARSH.road[2][1]}.0, (spot.x - ${MARSH.road[2][0]}.0) * ${((MARSH.road[5][1] - MARSH.road[2][1]) / (MARSH.road[5][0] - MARSH.road[2][0])).toFixed(4)});
        // And the head of the creek by the bridge, which is mud at low tide.
        still = max(still, step(${WATER.muddy[1]}.0, spot.z) * step(spot.z, ${WATER.muddy[3]}.0)
          * step(${WATER.muddy[0]}.0, spot.x) * smoothstep(${WATER.muddy[2]}.0, ${WATER.muddy[2]}.0 - ${WATER.muddyEase}.0, spot.x));
        float murk = 1.0 - exp(-depth * mix(${WATER.murk.toFixed(2)}, ${MARSH.murk.toFixed(1)}, still));
        vec3 body = mix(mix(deep, shallow, ${WATER.tint.toFixed(2)} * (1.0 - smoothstep(0.0, ${WATER.tintTo.toFixed(1)}, depth))), brown, still) * skyPower * light * mix(1.9, 0.9, stars);
        // Less light gets down into a hollow that was pressed into it.
        body *= 1.0 - 0.6 * swept * smoothstep(0.0, -1.6, spot.y);
        // Green light through the thin tops of the waves.
        body += shallow * max(0.0, dot(up.xz, -sunDir.xz)) * 0.48 * skyPower;

        vec3 h = normalize(toEye + sunDir);
        float tight = mix(1400.0, 260.0, smoothstep(0.0, 900.0, dist));
        float glint = pow(max(dot(up, h), 0.0), tight) * tight * 0.035;
        // Smooth curved sides would each throw back a whole sun: broken water
        // has hundreds of small ones instead, and froth has none.
        glint *= (1.0 - 0.9 * smoothstep(0.02, 0.2, length(slope))) * (1.0 - min(foam * 1.5, 1.0));
        vec3 c = mix(body, back, shine) + sunColor * glint * step(0.0, sunDir.y) * mix(0.75, 0.12, stars);
        float alpha = max(murk, shine);

        // Where it meets the land.
        float lap = sin(depth * 9.0 - time * 1.1 + lean(spot.xz, 17.0, vec2(0.004)).x * 5.0);
        float froth = max(smoothstep(0.5, 0.0, depth), wall < 0.6 ? 0.7 * smoothstep(-0.8, -0.1, wall) : 0.0) * smoothstep(0.25, 0.95, lap * 0.5 + 0.5 + lean(spot.xz, 3.1, vec2(0.02, 0.013)).y * 0.7);
        froth *= mapped ? 1.0 - still : 0.0;
        froth = max(froth, foam * 1.5);
        c = mix(c, vec3(0.85, 0.9, 0.92) * (0.6 + max(0.0, sunDir.y)) * skyPower * ${DAY}, froth * 0.55);
        alpha = max(alpha, froth * 0.6);
        gl_FragColor = vec4(c, clamp(alpha + smoothstep(120.0, 700.0, dist), 0.0, 1.0));
      }`,
  });
  const span = VIEW.far * 1.6;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(span, span).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial(surface(false)),
  );
  // Along with the rest of it, so that they come and go together.
  const bent = new THREE.Mesh(
    roundPiece(CANNON.hollow.reach),
    new THREE.ShaderMaterial(surface(true)),
  );
  bent.frustumCulled = false;
  bent.renderOrder = 5;
  mesh.add(bent);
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
    if (target) {
      asked ??= gl.createQuery();
    }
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
  let rarely = kept;
  const lastAt = new THREE.Vector3(1e9, 0, 0);
  const lastTurn = new THREE.Quaternion();
  const lastLight = new THREE.Color();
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
    ease(times) {
      rarely = kept * times;
    },
    reflect(renderer, camera, off, ready, draw) {
      bent.visible = splash.value.z < CANNON.hollow.lasts;
      if (!target) {
        return false;
      }
      camera.updateMatrixWorld();
      since++;
      const jumped = camera.position.distanceTo(lastAt) > WATER.reflectJump;
      const still =
        camera.position.equals(lastAt) && camera.quaternion.equals(lastTurn);
      // Another time of day: no sunset in the sea at midnight.
      const relit = !lastLight.equals(zenith.value);
      const every =
        rarely *
        (still ? WATER.reflectStillEvery : WATER.reflectEvery) *
        (off > WATER.distant.from ? WATER.distant.times : 1);
      if (!jumped && !relit && (!seen || since < every)) {
        return false;
      }
      since = 0;
      ready();
      lastLight.copy(zenith.value);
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
      draw(mirror);
      shadowMap.autoUpdate = true;
      renderer.setRenderTarget(null);
      mesh.visible = true;
      return true;
    },
  };
}

/** A disc in rings, closest together in the middle where it bends the most. */
function roundPiece(reach: number): THREE.BufferGeometry {
  const rings = 56;
  const round = 72;
  const at: Array<number> = [0, 0, 0];
  const index: Array<number> = [];
  for (let i = 1; i <= rings; i++) {
    const r = reach * Math.pow(i / rings, 1.6);
    for (let k = 0; k < round; k++) {
      const a = (k / round) * Math.PI * 2;
      at.push(Math.cos(a) * r, 0, Math.sin(a) * r);
      const next = (k + 1) % round;
      const here = 1 + (i - 1) * round;
      if (i === 1) {
        index.push(0, 1 + next, 1 + k);
      } else {
        const back = here - round;
        index.push(back + k, back + next, here + k);
        index.push(back + next, here + next, here + k);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(at), 3),
  );
  g.setIndex(index);
  return g;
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
