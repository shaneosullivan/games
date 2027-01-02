import * as THREE from "three";
import {PEEP, PEEP_PARS, peepUniforms} from "./peephole";
import {COVER_GLSL, FIGURES, QUAKE_GLSL, air, figure, quake} from "./air";
import {BEAMS, BEAMS_PARS, beams} from "./beams";
import {MEASURED, PACKED, PACKED_PARS, UV_STEPS} from "./packing";
import {LAYER, Surfaces} from "./surfaces";
import {CLOUDS, LIGHT, PERSON, TREMOR} from "../config";

// How everything is lit, and the material the town is made of.
//
// There is one sun but three lights: each holds a shadow picture of a bigger
// square of ground than the last, sharp underfoot and coarse at the horizon.
// Three.js would add the three together, so its loop over them is replaced
// here with one that lights by the first and asks whichever picture is
// sharpest at each spot whether the sun can see it.

const START = "#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )";
const END = "#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )";

const ONE_SUN = /* glsl */ `
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  DirectionalLight directionalLight = directionalLights[ 0 ];
  getDirectionalLightInfo( directionalLight, directLight );
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
    if ( receiveShadow ) {
      float sunlit = 1.0;
      vec2 e0 = abs( vDirectionalShadowCoord[ 0 ].xy - 0.5 ) * 2.0;
      vec2 e1 = abs( vDirectionalShadowCoord[ 1 ].xy - 0.5 ) * 2.0;
      float m0 = max( e0.x, e0.y );
      float m1 = max( e1.x, e1.y );
      #define SUN_SHADOW( I ) getShadow( directionalShadowMap[ I ], directionalLightShadows[ I ].shadowMapSize, 1.0, directionalLightShadows[ I ].shadowBias, 1.0, vDirectionalShadowCoord[ I ] )
      #if NUM_DIR_LIGHT_SHADOWS > 2
        #define WIDEST SUN_SHADOW( 2 )
      #else
        #define WIDEST 1.0
      #endif
      if ( m0 < 1.0 ) {
        sunlit = SUN_SHADOW( 0 );
        if ( m0 > 0.85 ) sunlit = mix( sunlit, SUN_SHADOW( 1 ), ( m0 - 0.85 ) / 0.15 );
      } else if ( m1 < 1.0 ) {
        sunlit = SUN_SHADOW( 1 );
        if ( m1 > 0.85 ) sunlit = mix( sunlit, WIDEST, ( m1 - 0.85 ) / 0.15 );
      } else {
        sunlit = WIDEST;
      }
      directLight.color *= sunlit;
    }
  #endif
  #ifdef TOWN_AIR
    // The shadow of the clouds: up the sun's ray to where they float.
    vec2 under = vWorld.xz + sunDir.xz / max( 0.12, sunDir.y ) * ${CLOUDS.base.toFixed(1)};
    directLight.color *= 1.0 - ${CLOUDS.shade.toFixed(2)} * cloudCover( under );
    // And the person's: see person/figure.ts. Not on themselves.
    #ifndef NO_FIGURE
      for ( int n = 0; n < ${FIGURES}; n ++ ) {
        if ( figureDark[ n ] <= 0.0 ) continue;
        vec3 inFigure = ( figureFrom[ n ] * vec4( vWorld, 1.0 ) ).xyz;
        if ( inFigure.z <= -1.0 || max( abs( inFigure.x ), abs( inFigure.y ) ) >= 0.98 ) continue;
        // Softer the further it has come, as they are.
        float soft = 0.006 + 0.004 * max( 0.0, inFigure.z );
        vec2 f = inFigure.xy * 0.5 + 0.5;
        float dark = 0.0;
        for ( int k = 0; k < 7; k ++ ) {
          float a = float( k ) * 1.0472;
          vec2 at = k == 6 ? f : f + vec2( cos( a ), sin( a ) ) * soft;
          // Each has its own part of the picture, side by side.
          at = clamp( at, 0.004, 0.996 );
          at.x = ( at.x + float( n ) ) / ${FIGURES}.0;
          dark += textureLod( figureMap, at, 0.0 ).r * ( k == 6 ? 0.28 : 0.12 );
        }
        directLight.color *= 1.0 - figureDark[ n ] * dark * ( 1.0 - smoothstep( ${PERSON.shadow.fades[0].toFixed(1)}, ${PERSON.shadow.fades[1].toFixed(1)}, inFigure.z ) );
      }
    #endif
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
`;

{
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  const a = chunk.indexOf(START);
  const b = chunk.indexOf(END);
  if (a < 0 || b < 0) {
    throw new Error("three's lighting has changed: see render/lit.ts");
  }
  THREE.ShaderChunk.lights_fragment_begin =
    chunk.slice(0, a) + ONE_SUN + chunk.slice(b);
}

/** The ground trembling: only what is level, and at the height of it, so that
 *  neither the walls nor the person do. */
const RIPPLE = /* glsl */ `
if (quakeAt.w > 0.0) {
  vec2 off = vWorld.xz - quakeAt.xz;
  if (dot(off, off) < ${(TREMOR.far * TREMOR.far).toFixed(1)}) {
    vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
    float lies = smoothstep(0.6, 0.8, dot(normal, up))
      * smoothstep(0.45, 0.25, abs(quakeOver(vWorld)));
    vec2 wave = quakeWave(off) * lies;
    vec2 away = off / max(length(off), 0.01);
    normal = normalize(normal - (viewMatrix * vec4(away.x, 0.0, away.y, 0.0)).xyz * wave.y * ${TREMOR.steep.toFixed(2)});
    diffuseColor.rgb *= 1.0 + wave.x * ${TREMOR.shade.toFixed(2)};
  }
}
`;

export interface Dressing {
  /** The ground, or laid on it: never to have a hole in it. See
   *  render/peephole.ts. */
  whole?: boolean;
  /** For what a `MeshBuilder` cuts into squares: see render/packing.ts. */
  packed?: boolean;
  uniforms?: Record<string, THREE.IUniform>;
  vertexPars?: string;
  /** After the corner's position is known in its own space: `transformed`. */
  vertex?: string;
  fragmentPars?: string;
  /** Where three would look up the picture: sets `diffuseColor`. */
  colour?: string;
  /** Sets `roughnessFactor`. */
  rough?: string;
  /** Changes `normal`, which is in the camera's space. */
  bend?: string;
  /** Adds to `totalEmissiveRadiance`. */
  glow?: string;
  /** Last word on `material`, before any light falls on it. */
  finish?: string;
  /** Changes light that has been added up: `reflectedLight`. */
  after?: string;
}

/** Every lit material goes through here: it is what gives it the clouds'
 *  shadows, a position in the world, and whatever else it asks for. */
export function dress<M extends THREE.MeshStandardMaterial>(
  material: M,
  d: Dressing = {},
): M {
  material.defines = {...material.defines, TOWN_AIR: ""};
  material.userData.cut = !d.whole;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      sunDir: air.sunDir,
      cover: air.cover,
      drift: air.drift,
      airTime: air.time,
      figureMap: figure.map,
      figureFrom: figure.from,
      figureDark: figure.dark,
      quakeAt: quake.at,
      quakeLean: quake.lean,
      ...peepUniforms,
      ...beams,
      ...d.uniforms,
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vWorld;
        uniform float airTime;
        ${QUAKE_GLSL}
        ${d.packed ? PACKED_PARS : ""}
        ${d.vertexPars ?? ""}`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        `#include <beginnormal_vertex>
        ${d.packed ? PACKED : ""}`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        ${d.vertex ?? ""}
        {
          vec4 w = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            w = instanceMatrix * w;
          #endif
          vWorld = (modelMatrix * w).xyz;
        }`,
      );
    let f = shader.fragmentShader.replace(
      "#include <common>",
      `#include <common>
      varying vec3 vWorld;
      uniform vec3 sunDir;
      uniform float airTime;
      uniform sampler2D figureMap;
      uniform mat4 figureFrom[${FIGURES}];
      uniform float figureDark[${FIGURES}];
      ${COVER_GLSL}
      ${QUAKE_GLSL}
      ${PEEP_PARS}
      ${BEAMS_PARS}
      ${d.fragmentPars ?? ""}`,
    );
    const after = (chunk: string, code: string | undefined): void => {
      if (code) {
        f = f.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);
      }
    };
    after("clipping_planes_fragment", PEEP);
    after("color_fragment", d.colour);
    after("roughnessmap_fragment", d.rough);
    after("normal_fragment_maps", `${d.bend ?? ""}\n${RIPPLE}`);
    after("emissivemap_fragment", d.glow);
    after("lights_physical_fragment", d.finish);
    after(
      "lights_fragment_end",
      `reflectedLight.indirectDiffuse *= vec3(${LIGHT.skyTint.map(n => n.toFixed(2)).join(", ")});
      ${BEAMS}
      ${d.after ?? ""}`,
    );
    shader.fragmentShader = f;
  };
  // Two materials with different code must not be taken for the same one.
  const key = JSON.stringify([
    d.packed,
    d.vertexPars,
    d.vertex,
    d.colour,
    d.bend,
    d.glow,
    d.finish,
    d.after,
  ]);
  material.customProgramCacheKey = () => key;
  return material;
}

/** Shader source that reads the two stacks of materials. */
export const SURFACE_GLSL = /* glsl */ `
uniform mediump sampler2DArray surfaceColour;
uniform mediump sampler2DArray surfaceRelief;
vec4 surfColour(vec2 uv, float layer) {
  vec4 c = texture(surfaceColour, vec3(uv, layer));
  c.rgb = c.rgb * c.rgb * 1.2;
  return c;
}
// Tilts a surface by a relief: which way the picture runs over it is worked
// out from how it changes from one screen pixel to the next.
vec3 tilt(vec3 n, vec2 lean, vec2 uv, vec3 eye) {
  vec3 px = dFdx(eye), py = dFdy(eye);
  vec2 ux = dFdx(uv), uy = dFdy(uv);
  vec3 a = cross(py, n), b = cross(n, px);
  vec3 t = a * ux.x + b * uy.x;
  vec3 v = a * ux.y + b * uy.y;
  float k = inversesqrt(max(max(dot(t, t), dot(v, v)), 1e-12));
  return normalize(n * sqrt(max(0.05, 1.0 - dot(lean, lean))) + (t * lean.x + v * lean.y) * k);
}
`;

/**
 * A face's layer travels in its texture coordinate: the second number is the
 * layer times this, plus where on the picture. So a coordinate must stay
 * inside its band — under this many repeats up a wall, which at two or three
 * metres a repeat no building here comes near.
 */
export const BAND = 64;

let town: THREE.MeshStandardMaterial | null = null;
let painted: THREE.MeshStandardMaterial | null = null;

/** The same, for what is painted on a street. The street is drawn a little
 *  nearer than it is, and the more so the flatter it is seen, which further
 *  off than a few steps is more than the thickness of any paint: so the paint
 *  is drawn nearer still. */
export function townPaint(): THREE.MeshStandardMaterial {
  if (!painted) {
    const from = townMaterial();
    painted = from.clone();
    painted.onBeforeCompile = from.onBeforeCompile;
    painted.customProgramCacheKey = from.customProgramCacheKey;
    painted.userData.cut = false;
    painted.userData.distant = undefined;
    painted.polygonOffset = true;
    painted.polygonOffsetFactor = -2;
    painted.polygonOffsetUnits = -4;
  }
  return painted;
}

/**
 * The one material every built thing is drawn with: walls, roofs, windows,
 * doors, quays, kerbs, posts. Each corner says which layer it wants and what
 * colour to stain it, and carries four more numbers, `aux`:
 *
 * - on a wall: height above the ground and depth below the eaves (both over
 *   16 m), a number of the building's own, and how weathered it is;
 * - on glass: the width and height of the pane (over 8 m), and a number that
 *   settles what is in the room behind it.
 */
export function townMaterial(stacks?: Surfaces): THREE.MeshStandardMaterial {
  if (town) {
    return town;
  }
  if (!stacks) {
    throw new Error("the town's materials have not been painted yet");
  }
  const is = (layer: number): string => `abs(surfLayer - ${layer}.0) < 0.5`;
  town = dress(
    new THREE.MeshStandardMaterial({vertexColors: true, roughness: 1}),
    {
      packed: true,
      uniforms: {
        surfaceColour: {value: stacks.colour},
        surfaceRelief: {value: stacks.relief},
      },
      vertexPars: /* glsl */ `
        attribute vec4 aux;
        varying vec2 vSurf;
        varying vec4 vAux;`,
      vertex: /* glsl */ `
        vSurf = uv;
        vAux = aux;
        #ifdef MAY_BE_PACKED
          if (packedAs < ${MEASURED}.0) {
            vSurf = vec2(uv.x / ${UV_STEPS.across}.0, uv.y / ${UV_STEPS.up}.0 + (packedAs + 0.5) * ${BAND}.0);
          }
        #endif`,
      fragmentPars: /* glsl */ `
        varying vec2 vSurf;
        varying vec4 vAux;
        ${SURFACE_GLSL}
        float h11(float p) { return fract(sin(p * 127.1) * 43758.5453); }
        ${ROOM_GLSL}`,
      colour: /* glsl */ `
        float surfLayer = floor(vSurf.y / ${BAND}.0);
        vec2 surfUv = vec2(vSurf.x, vSurf.y - surfLayer * ${BAND}.0);
        vec4 surfC = surfColour(surfUv, surfLayer);
        vec4 surfR = texture(surfaceRelief, vec3(surfUv, surfLayer));
        float glass = smoothstep(0.75, 0.95, surfC.a);
        float brass = smoothstep(0.3, 0.45, surfC.a) * (1.0 - smoothstep(0.55, 0.7, surfC.a));
        // Colours travel as their square roots, to keep the darks.
        vec3 stain = vColor.rgb * vColor.rgb;
        // The colour written down was that of the wall as a whole, so a
        // picture only says how each spot differs from its own average.
        if (surfC.a < 0.25 && (surfLayer < ${LAYER.glass}.0 || surfLayer > ${LAYER.hole}.0)) {
          vec3 mean = textureLod(surfaceColour, vec3(0.5, 0.5, surfLayer), 12.0).rgb;
          surfC.rgb /= max(dot(mean * mean * 1.2, vec3(0.333)), 0.05) * 1.06;
        }
        vec3 paintC = surfC.rgb * stain;
        paintC = mix(paintC, vec3(0.75, 0.52, 0.22), brass);
        // Weather. Broad patchiness everywhere; streaks down from the eaves;
        // green and grey splashed up from the street.
        vec3 facing = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        float across = abs(facing.x) > abs(facing.z) ? vWorld.z : vWorld.x;
        vec3 big = texture(surfaceColour, vec3(vWorld.xz * 0.021 + vWorld.y * 0.017, ${LAYER.noise}.0)).rgb;
        vec3 streak = texture(surfaceColour, vec3(across * 0.09, vWorld.y * 0.035, ${LAYER.noise}.0)).rgb;
        float weather = vAux.w * (1.0 - glass);
        float upWall = vAux.x * 16.0;
        float downWall = vAux.y * 16.0;
        paintC *= 1.0 + (big.r - 0.5) * 0.34 * weather;
        float upright = 1.0 - smoothstep(0.1, 0.3, abs(facing.y));
        float runs = smoothstep(0.52, 0.85, streak.g) * exp(-downWall * 0.8) * upright;
        float splash = upright * exp(-upWall * 2.6) * (0.35 + 0.9 * big.b);
        paintC = mix(paintC, paintC * vec3(0.5, 0.51, 0.47), clamp(runs * 0.5 * weather, 0.0, 0.6));
        paintC = mix(paintC, paintC * vec3(0.46, 0.47, 0.4), clamp(splash * weather, 0.0, 0.75));
        diffuseColor.rgb = paintC * (1.0 - glass);`,
      rough: "roughnessFactor = mix(surfR.b, 0.05, glass);",
      bend: /* glsl */ `
        vec2 lean = surfR.rg * 2.0 - 1.0;
        // Old glass is not flat, and it is that which makes it look like
        // glass: each pane catches the sky its own way.
        lean = mix(lean, (vec2(h11(floor(surfUv.x * 2.0) + vAux.z * 91.0), h11(floor(surfUv.y * 2.0) + vAux.z * 57.0)) - 0.5) * 0.035, glass);
        normal = tilt(normal, lean, vSurf, -vViewPosition);
        metalnessFactor = max(metalnessFactor, brass);`,
      glow: /* glsl */ `
        if (glass > 0.01) {
          bool shop = ${is(LAYER.shopGlass)};
          vec3 inward = -facing * sign(dot(facing, cameraPosition - vWorld));
          vec3 right = normalize(cross(inward, vec3(0.0, 1.0, 0.0)));
          vec3 ray = normalize(vWorld - cameraPosition);
          vec2 size = vAux.xy * 8.0;
          vec3 local = vec3(dot(ray, right), ray.y, max(0.02, dot(ray, inward)));
          float church = ${is(LAYER.lancet)} ? 1.0 : 0.0;
          vec3 seen = room(vec2(surfUv.x, 1.0 - fract(surfUv.y)) * size, size, local, vAux.z, shop);
          totalEmissiveRadiance += mix(seen, vec3(0.012, 0.016, 0.022), church) * glass * ${LIGHT.indoors.toFixed(2)};
        }`,
      finish: /* glsl */ `
        // Two faces of glass throw back about twice what one would.
        material.specularColor = mix(material.specularColor, vec3(0.085), glass);`,
      after: /* glsl */ `
        float shut = surfR.a;
        reflectedLight.indirectDiffuse *= shut;
        reflectedLight.directDiffuse *= mix(1.0, shut, 0.45);
        reflectedLight.indirectSpecular *= mix(shut, 1.0, glass);`,
    },
  );
  town.userData.distant = "town";
  return town;
}

/**
 * What is behind a window: a room that is not there.
 *
 * The line of sight is carried on through the glass to the walls, floor and
 * ceiling of a plain box, and whichever it meets first is what is seen. As
 * you walk past, the far wall slides behind the frame as a real one would.
 */
const ROOM_GLSL = /* glsl */ `
vec3 room(vec2 p, vec2 size, vec3 d, float seed, bool shop) {
  float s1 = h11(seed * 13.0 + 1.0), s2 = h11(seed * 29.0 + 2.0), s3 = h11(seed * 47.0 + 3.0);
  // Nought is for a wall of glass, that has neither curtains nor blinds.
  if (seed < 0.002) {
    s2 = 0.235;
  }
  vec3 light = shop ? vec3(1.0, 0.86, 0.66) * 1.1 : mix(vec3(0.5, 0.55, 0.62), vec3(0.9, 0.7, 0.48), s3 * s3) * 0.42;
  if (!shop) {
    // Curtains hang just inside, drawn back by more or less.
    float side = min(p.x + d.x / d.z * 0.1, size.x - p.x - d.x / d.z * 0.1);
    float drawn = size.x * (0.05 + 0.24 * s1);
    if (s2 > 0.25 && side < drawn) {
      float fold = 0.72 + 0.28 * sin((side + p.y * 0.03) * 95.0);
      vec3 cloth = mix(vec3(0.86, 0.82, 0.74), vec3(h11(seed * 3.0), h11(seed * 5.0), h11(seed * 7.0)), s3 * 0.6);
      return cloth * fold * 0.62;
    }
    // Or a blind, part of the way down.
    float hang = size.y * (0.12 + 0.6 * fract(s1 * 7.0));
    if (s2 < 0.22 && size.y - p.y < hang) {
      return vec3(0.8, 0.78, 0.72) * (0.82 + 0.08 * sin(p.y * 160.0)) * 0.7;
    }
  }
  float wide = shop ? 1.6 : 0.8;
  vec3 lo = vec3(-wide, shop ? -0.55 : -0.9, 0.0);
  vec3 hi = vec3(size.x + wide, size.y + (shop ? 0.35 : 0.5), shop ? 5.5 : 3.4);
  vec3 o = vec3(p, 0.0);
  if (shop) {
    // The things in the window, on a step behind the glass.
    float t = 0.45 / d.z;
    vec2 q = o.xy + d.xy * t;
    float slot = floor(q.x / 0.34);
    float tall = 0.16 + 0.55 * h11(slot + seed * 61.0);
    float in01 = abs(fract(q.x / 0.34) - 0.5);
    if (q.y > -0.1 && q.y < tall && in01 < 0.24 + 0.2 * h11(slot * 3.0 + seed)) {
      vec3 thing = vec3(h11(slot + 0.3), h11(slot * 1.7 + 0.7), h11(slot * 2.3 + 0.1));
      thing = mix(vec3(dot(thing, vec3(0.33))), thing, 0.8);
      return thing * light * (0.55 + 0.4 * q.y / tall) * (1.1 - in01);
    }
  }
  vec3 far = (mix(lo, hi, step(0.0, d)) - o) / d;
  float t = min(far.x, min(far.y, far.z));
  vec3 q = o + d * t;
  vec3 wallC = mix(vec3(0.75, 0.7, 0.62), vec3(h11(seed * 17.0), h11(seed * 19.0), h11(seed * 23.0)), 0.35);
  vec3 c;
  if (t == far.z) {
    c = wallC;
    if (shop) {
      vec2 g = vec2(q.x / 0.5, q.y / 0.42);
      vec2 f = fract(g);
      float n = h11(floor(g.x) * 7.0 + floor(g.y) * 31.0 + seed);
      float stock = step(0.12, f.x) * step(f.x, 0.9) * step(0.1, f.y) * step(f.y, 0.35 + 0.5 * n);
      c = mix(c * 0.55, vec3(h11(n * 91.0), h11(n * 57.0), h11(n * 33.0)) * 0.9, stock);
    } else {
      // A picture on the far wall, or a door through it.
      vec2 m = abs(q.xy - vec2(size.x * (0.25 + 0.5 * s1), size.y * 0.52));
      if (m.x < 0.34 && m.y < 0.26) { c = vec3(s1, s2, s3) * 0.6 + 0.12; }
      if (m.x < 0.38 && m.y < 0.3 && !(m.x < 0.34 && m.y < 0.26)) { c = vec3(0.16, 0.12, 0.08); }
    }
  } else if (t == far.y) {
    c = d.y > 0.0 ? vec3(0.85) : vec3(0.42, 0.3, 0.2);
  } else {
    c = wallC * 0.82;
  }
  // Daylight gets a little way in; a shop has lamps.
  float reach = shop ? 0.55 + 0.45 * exp(-q.z * 0.2) : 0.16 + 0.84 * exp(-q.z * 0.85);
  return c * light * reach;
}
`;
