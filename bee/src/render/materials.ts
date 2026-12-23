import * as THREE from "three";

/** Where each step of the ramp sits (0 facing away, 1 facing the light)... */
const RAMP_STEPS = [0.3, 0.52, 0.78] as const;
/** ...how bright it is between them... */
const RAMP_LEVELS = [0.5, 0.74, 0.92, 1] as const;
/** ...and how far either side of a step the two are blended. */
const RAMP_SOFTNESS = 0.09;

/**
 * The toon ramp: four bands, melted into each other.
 *
 * MeshToonMaterial samples this instead of a smooth Lambert falloff. The bands
 * used to have hard edges, which suited shapes made of flat facets; across a
 * smoothly curved cheek the same edge is a scar. Softened, light still falls
 * in broad painted areas but rolls from one to the next.
 */
function makeToonRamp(): THREE.DataTexture {
  const size = 64;
  const texels = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    const x = i / (size - 1);
    let level: number = RAMP_LEVELS[0];
    RAMP_STEPS.forEach((step, n) => {
      const t = THREE.MathUtils.smoothstep(
        x,
        step - RAMP_SOFTNESS,
        step + RAMP_SOFTNESS,
      );
      level += (RAMP_LEVELS[n + 1] - RAMP_LEVELS[n]) * t;
    });
    texels[i] = Math.round(level * 255);
  }
  const tex = new THREE.DataTexture(texels, size, 1, THREE.RedFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

let ramp: THREE.DataTexture | null = null;
export function toonRamp(): THREE.DataTexture {
  ramp ??= makeToonRamp();
  return ramp;
}

/** Toon material driven by per-vertex colour, so a whole merged prop is one draw call. */
export function vertexToon(): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    vertexColors: true,
    gradientMap: toonRamp(),
  });
}

/** How strong the light round a character's edge is, and how tight to it. */
const RIM = {strength: 0.34, power: 2.6} as const;

let characterMat: THREE.MeshToonMaterial | null = null;

/**
 * `vertexToon` for anybody with a face: the same, plus a rim of light.
 *
 * The rim is what lifts a brown bear off a green hill. It is a dot product and
 * a power per pixel on the few characters that wear it - no extra light, no
 * extra pass - and it takes the surface's own colour, so it reads as fluff
 * catching the sun rather than as an outline.
 *
 * One material shared by every character. Anything that needs to tint or fade
 * one of them has to clone it, `onBeforeCompile` and all.
 */
export function characterToon(): THREE.MeshToonMaterial {
  if (!characterMat) {
    characterMat = vertexToon();
    characterMat.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        /* glsl */ `
          float rim = pow(
            1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0),
            ${RIM.power.toFixed(2)}
          );
          // Mostly from above, the way sky light falls.
          rim *= 0.45 + 0.55 * clamp(
            (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).y * normal.y + 0.3, 0.0, 1.0
          );
          outgoingLight += (diffuseColor.rgb * 0.8 + 0.12) * rim * ${RIM.strength.toFixed(2)};
          #include <opaque_fragment>
        `,
      );
    };
    characterMat.customProgramCacheKey = () => "characterToon";
  }
  return characterMat;
}

/**
 * `vertexToon` for petals and leaves: one sheet thick, seen from both sides.
 *
 * Both sides are lit as the top one. Turning the normal round for the back, as
 * three does, is right for a wall and wrong for a petal, which glows with the
 * light coming through it — and a white rose seen from below went mauve.
 */
export function petalToon(): THREE.MeshToonMaterial {
  const mat = vertexToon();
  mat.side = THREE.DoubleSide;
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      `#include <normal_fragment_begin>
      normal = normalize(vNormal);`,
    );
  };
  mat.customProgramCacheKey = () => "petalToon";
  return mat;
}

let wingMat: THREE.MeshToonMaterial | null = null;

/**
 * Wings: see-through membrane and solid veins in one mesh, because the opacity
 * is in the vertices. Seen from both sides, and never written to the depth
 * buffer, or a wing would hide the body behind it.
 */
export function wingToon(): THREE.MeshToonMaterial {
  if (!wingMat) {
    wingMat = vertexToon();
    wingMat.transparent = true;
    wingMat.side = THREE.DoubleSide;
    wingMat.depthWrite = false;
  }
  return wingMat;
}

export function solidToon(color: number): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({color, gradientMap: toonRamp()});
}

/**
 * Paints every vertex a single colour so the geometry can be merged with
 * others. Also de-indexes: three's primitives are a mix of indexed
 * (Cylinder, Sphere, Torus) and non-indexed (Icosahedron), and
 * mergeGeometries refuses to mix the two.
 */
export function paint(
  source: THREE.BufferGeometry,
  color: number,
): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source;
  const c = new THREE.Color(color);
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return geo;
}

/**
 * Keeps a model's own per-vertex colours instead of repainting it one flat
 * tone — the path for a mesh painted in Blender and exported with COLOR_0.
 *
 * Same shape as what `paint` produces, so the two can be merged together: a
 * de-indexed geometry carrying a plain Float32 RGB `color` attribute the toon
 * material reads. Any alpha in the source is dropped, and the values are taken
 * as-is because glTF's COLOR_0 is already in the linear space the material
 * wants — the same space `paint` converts its sRGB hex into.
 */
export function carryColour(
  source: THREE.BufferGeometry,
): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source;
  const src = geo.getAttribute("color");
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = src.getX(i);
    arr[i * 3 + 1] = src.getY(i);
    arr[i * 3 + 2] = src.getZ(i);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return geo;
}
