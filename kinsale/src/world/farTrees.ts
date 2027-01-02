import * as THREE from "three";
import {GREEN} from "../config";
import type {Quality} from "../config";
import {Pass} from "../render/air";
import {plain} from "../render/plain";
import {dress} from "../render/lit";

// Trees a long way off: each is one flat picture of itself, turned to face
// whoever is looking.
//
// There are a quarter of a million plants, and from up in the air every one of
// them is in view and a few pixels across. So when the game starts each kind
// is drawn from four heights, from level with it to straight above, and it is
// those that are shown. They are not photographs of a lit tree: what is kept
// at each spot is which way the leaves face and how deep in the crown they
// are, and the sun falls on that afresh, so a far wood is lit as a near one.

/** One kind of tree, to have its picture taken. */
export interface Sitter {
  geometry: THREE.BufferGeometry;
  /** How far off it is before the picture will do, metres. */
  from: number;
}

// Where one way of drawing a tree gives way to the next, both are drawn, each
// in the pixels the other leaves: more and more of them the further off it is.
// Both go by the same number for each pixel, so there is never a hole.

/** Shader source for the corners: works out how much of a tree this far off
 *  is to be seen, and says false if that is none. */
export const MELT_VERTEX_GLSL = /* glsl */ `
  varying vec2 vMelt;
  float meltAt(float off, float line) {
    return line <= 0.0 ? 1.0 : clamp((off / line - ${(1 - GREEN.melt).toFixed(3)}) / ${GREEN.melt.toFixed(3)}, 0.0, 1.0);
  }
  bool melt(float off, float from, float to) {
    vMelt = vec2(meltAt(off, from), meltAt(off, to));
    return vMelt.x > 0.0 && vMelt.y < 1.0;
  }`;

/** And for the pixels: leaves out the ones that are the other's. */
export const MELT_GLSL = /* glsl */ `
  varying vec2 vMelt;
  void melted() {
    float mine = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
    if (mine >= vMelt.x || mine < vMelt.y) discard;
  }`;

/** Where a plant is and what colour, as the pictures want it. */
export interface FarPlants {
  /** x, height of the ground, z and size of each. */
  spots: Float32Array;
  /** Square root of its colour, and its `kindAndTurn`, a byte each. They are
   *  in the order of their turns, the last to go first. */
  looks: Uint8Array;
  sphere: THREE.Sphere;
}

// Further off still there need not be as many, on a device that is slow. Each
// has its turn to go, and has shrunk to nothing by the time it comes, so no
// tree is ever seen to vanish.

/** Kinds there is room for in the byte that says which one it is: what is left
 *  of it is when its turn is. */
const KINDS = 8;
const TURNS = 256 / KINDS;

/** For the last byte of `looks`. `turn` is from 0, the last to go, to 1. */
export function kindAndTurn(kind: number, turn: number): number {
  return kind + KINDS * Math.min(TURNS - 1, Math.floor(turn * TURNS));
}

/** Heights each is drawn from: 0, 30, 60 and 90 degrees. */
const TILTS = 4;
/** Room round the edge of each, so that they do not run into each other when
 *  they are shrunk. */
const MARGIN = 1.08;
/** Brightness is kept as its square root, out of this much. */
const BRIGHTEST = 1.6;

/** Middle of a kind, and its reach from there to its furthest leaf. */
function frameOf(geometry: THREE.BufferGeometry): [number, number] {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox as THREE.Box3;
  const middle = (box.min.y + box.max.y) / 2;
  const at = geometry.getAttribute("position");
  let reach = 0;
  for (let i = 0; i < at.count; i++) {
    reach = Math.max(
      reach,
      Math.hypot(at.getX(i), at.getY(i) - middle, at.getZ(i)),
    );
  }
  return [middle, reach * MARGIN];
}

const COPY = /* glsl */ `
  uniform sampler2D from;
  void main() { gl_FragColor = texelFetch(from, ivec2(gl_FragCoord.xy), 0); }`;

function takePictures(
  renderer: THREE.WebGLRenderer,
  leaves: THREE.Texture,
  sitters: ReadonlyArray<Sitter>,
  frames: ReadonlyArray<[number, number]>,
): THREE.Texture {
  const size = GREEN.farPicture;
  const [wide, tall] = [size * sitters.length, size * TILTS];
  // Drawn into one with its edges smoothed, and kept in one without: what it
  // takes to smooth them is eight times the picture, and lasts as long as it.
  const smooth = new THREE.WebGLRenderTarget(wide, tall, {samples: 4});
  const target = new THREE.WebGLRenderTarget(wide, tall, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const scene = new THREE.Scene();
  // Behind them all, nothing: but nothing of a middling colour and facing the
  // front, since it is mixed in at the edges when the picture is shrunk.
  const nothing = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
      vertexShader:
        "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader:
        "void main() { gl_FragColor = vec4(0.5, 0.5, 0.45, 0.0); }",
    }),
  );
  nothing.frustumCulled = false;
  nothing.renderOrder = -1;
  scene.add(nothing);
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    blending: THREE.NoBlending,
    uniforms: {leaves: {value: leaves}},
    vertexShader: /* glsl */ `
      attribute vec3 leafy;
      varying vec3 vFacing;
      varying vec2 vLeaf;
      varying float vShade;
      void main() {
        vFacing = mat3(modelViewMatrix) * normal;
        vLeaf = uv;
        vShade = leafy.x;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D leaves;
      varying vec3 vFacing;
      varying vec2 vLeaf;
      varying float vShade;
      void main() {
        float light = 0.34;
        if (vLeaf.x < 2.0) {
          vec4 leaf = texture2D(leaves, vLeaf);
          if (leaf.a < 0.42) discard;
          light = min(leaf.g * 1.55, 4.0);
        }
        vec3 n = normalize(vFacing);
        n = normalize(vec3(n.xy, max(n.z, 0.0)) + vec3(0.0, 0.0, 1e-4));
        gl_FragColor = vec4(n.xy * 0.5 + 0.5, sqrt(clamp(light * vShade / ${BRIGHTEST}, 0.0, 1.0)), 1.0);
      }`,
  });
  sitters.forEach((sitter, s) => {
    const [middle, reach] = frames[s];
    for (let t = 0; t < TILTS; t++) {
      const mesh = new THREE.Mesh(sitter.geometry, material);
      mesh.position.y = -middle;
      const tilted = new THREE.Group();
      tilted.add(mesh);
      tilted.rotation.x = ((t / (TILTS - 1)) * Math.PI) / 2;
      tilted.scale.setScalar(0.5 / reach);
      tilted.position.set(s + 0.5, t + 0.5, 0);
      scene.add(tilted);
    }
  });
  const camera = new THREE.OrthographicCamera(
    0,
    sitters.length,
    TILTS,
    0,
    -1,
    1,
  );
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(smooth);
  renderer.render(scene, camera);
  const copy = new Pass(COPY, {from: {value: smooth.texture}});
  copy.draw(renderer, target);
  renderer.setRenderTarget(before);
  copy.material.dispose();
  smooth.dispose();
  material.dispose();
  nothing.geometry.dispose();
  nothing.material.dispose();
  return target.texture;
}

/** Turns each picture to face the eye, or the sun when it is a shadow that is
 *  being drawn, and folds away those too near to be seen as one. */
const facing = (kinds: number, sunward: boolean): string => /* glsl */ `
  {
    int packed = int(look.a * 255.0 + 0.5);
    int kind = packed % ${KINDS};
    float off = distance(tree.xyz, nearFrom);
    float left = mix(1.0, thins.z, smoothstep(thins.x, thins.y, off));
    float big = tree.w
      * clamp((left * ${(1 + GREEN.thinning.soft).toFixed(3)} - float(packed / ${KINDS}) / ${TURNS}.0) / ${GREEN.thinning.soft.toFixed(3)}, 0.0, 1.0)
      * mix(1.0, inversesqrt(left), ${GREEN.thinning.fuller.toFixed(3)});
    vec3 frame = frames[kind];
    vec3 toEye = ${
      sunward
        ? "vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])"
        : "normalize(farEye - tree.xyz)"
    };
    vec3 across = cross(vec3(0.0, 1.0, 0.0), toEye);
    across = dot(across, across) < 1e-6 ? vec3(1.0, 0.0, 0.0) : normalize(across);
    vec3 upward = cross(toEye, across);
    // Every second one the other way round, or a hedge would be a pattern.
    float flip = fract(tree.x * 7.31 + tree.z * 3.17) < 0.5 ? -1.0 : 1.0;
    vStain = look.rgb * look.rgb;
    float tilt = clamp(asin(clamp(toEye.y, 0.0, 1.0)) / 1.570796, 0.0, 1.0) * ${TILTS - 1}.0;
    float row = min(floor(tilt), ${TILTS - 2}.0);
    vPicture = vec3((float(kind) + 0.5 + 0.5 * position.x * flip) / ${kinds}.0, (row + 0.5 + 0.5 * position.y) / ${TILTS}.0, tilt - row);
    vAcross = mat3(viewMatrix) * across * flip;
    vUpward = mat3(viewMatrix) * upward;
    vToward = mat3(viewMatrix) * toEye;
    float reach = melt(off, frame.z, 1e9) ? frame.y * big${sunward ? " * bulk" : ""} : 0.0;
    vReach = reach;
    transformed = tree.xyz + vec3(0.0, frame.x * big, 0.0)
      + (across * position.x + upward * position.y) * reach;
    // Brought forward, so that a bank does not cut off its lower half.
    transformed += toEye * reach * ${sunward ? "0.0" : "0.5"};
  }`;

const facingPars = (kinds: number): string => /* glsl */ `
  attribute vec4 tree;
  attribute vec4 look;
  uniform vec3 frames[${kinds}];
  uniform vec3 nearFrom;
  uniform vec3 thins;
  uniform float bulk;
  uniform vec3 farEye;
  varying vec3 vStain;
  varying vec3 vPicture;
  varying vec3 vAcross;
  varying vec3 vUpward;
  varying vec3 vToward;
  varying float vReach;
  ${MELT_VERTEX_GLSL}`;

const PICTURE = /* glsl */ `
  uniform sampler2D farTrees;
  varying vec3 vStain;
  varying vec3 vPicture;
  varying vec3 vAcross;
  varying vec3 vUpward;
  varying vec3 vToward;
  vec4 farTree() {
    vec4 c = mix(
      texture2D(farTrees, vPicture.xy),
      texture2D(farTrees, vPicture.xy + vec2(0.0, ${(1 / TILTS).toFixed(4)})),
      vPicture.z
    );
    // As with the leaves: what is shrunk goes thin, and is thickened again.
    vec2 texels = fwidth(vPicture.xy) * vec2(textureSize(farTrees, 0));
    float mip = max(0.0, log2(max(texels.x, texels.y)));
    c.a = min(1.0, c.a * (1.0 + mip * ${GREEN.farThicken.toFixed(2)}));
    return c;
  }`;

export interface FarTrees {
  /** One mesh for all the plants in a square, whatever kind they are. */
  mesh(plants: FarPlants): THREE.Mesh;
  /** Where the camera is: they face it. */
  eye: THREE.Vector3;
  /** How many of those that are all at least this far off are to be seen at
   *  all, as a share of them. */
  shareAt(metres: number): number;
  /** How much bigger their shadows are drawn than they are. */
  bulk: THREE.IUniform<number>;
}

export function buildFarTrees(
  renderer: THREE.WebGLRenderer,
  leaves: THREE.Texture,
  sitters: ReadonlyArray<Sitter>,
  nearFrom: THREE.IUniform,
  /** What light coming through the leaves adds. */
  glow: string,
  {woods, thins}: Pick<Quality, "woods" | "thins">,
  /** Whether they are lit as the town beyond is, and with shadows on them. */
  plainly: {shade: boolean} | null,
): FarTrees {
  const [from, to] = thins;
  const frames = sitters.map(s => frameOf(s.geometry));
  const kinds = sitters.length;
  const eye = new THREE.Vector3();
  const uniforms = {
    farTrees: {value: takePictures(renderer, leaves, sitters, frames)},
    frames: {
      value: sitters.map(
        (s, i) => new THREE.Vector3(frames[i][0], frames[i][1], s.from),
      ),
    },
    nearFrom,
    thins: {value: new THREE.Vector3(from, to, woods)},
    farEye: {value: eye},
    bulk: {value: 1},
  };
  const material = dress(
    new THREE.MeshStandardMaterial({
      alphaTest: 0.42,
      alphaToCoverage: true,
      side: THREE.DoubleSide,
      roughness: 0.78,
    }),
    {
      uniforms,
      vertexPars: `uniform vec3 sunDir;\n${facingPars(kinds)}`,
      vertex: facing(kinds, false),
      fragmentPars: `${PICTURE}\n${MELT_GLSL}`,
      colour: /* glsl */ `
        melted();
        vec4 far = farTree();
        diffuseColor.a = far.a;
        diffuseColor.rgb = vec3(0.92, 1.0, 0.62) * vStain * far.b * far.b * ${(BRIGHTEST * GREEN.farShade).toFixed(3)};
        vec2 farN = far.rg * 2.0 - 1.0;`,
      bend: /* glsl */ `
        normal = normalize(vAcross * farN.x + vUpward * farN.y + vToward * sqrt(max(0.0, 1.0 - dot(farN, farN))));`,
      after: glow,
    },
  );
  const cheap = plainly
    ? plain({
        shade: plainly.shade,
        side: THREE.DoubleSide,
        alphaToCoverage: true,
        uniforms,
        vertexShader: /* glsl */ `
          ${facingPars(kinds)}
          varying vec3 vTowardSun;
          void main() {
            vec3 transformed = position;
            ${facing(kinds, false)}
            // All of the sun: how each leaf lies to it is in the picture.
            shine(tree.xyz + sunDir * vReach * ${GREEN.farSunny.toFixed(2)}, sunDir);
            vTowardSun = (viewMatrix * vec4(sunDir, 0.0)).xyz;
            gl_Position = projectionMatrix * viewMatrix * vec4(transformed, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          ${PICTURE}
          ${MELT_GLSL}
          varying vec3 vTowardSun;
          void main() {
            melted();
            vec4 far = farTree();
            float solid = smoothstep(0.42, 0.42 + max(fwidth(far.a), 0.001), far.a);
            if (solid <= 0.0) discard;
            vec3 c = vec3(0.92, 1.0, 0.62) * vStain * far.b * far.b * ${(BRIGHTEST * GREEN.farShade).toFixed(3)};
            vec2 farN = far.rg * 2.0 - 1.0;
            vec3 n = normalize(vAcross * farN.x + vUpward * farN.y + vToward * sqrt(max(0.0, 1.0 - dot(farN, farN))));
            // And a little through the leaves, whichever way they face.
            float sun = max(0.0, dot(n, vTowardSun)) + 0.12;
            gl_FragColor = vec4(c * (vSunny * sun * sunny() + vShady), solid);
          }`,
      })
    : null;
  // A flat tree would stand half in the shadow of its own picture, so where
  // it asks whether the sun can see it is out on its sunny side.
  const dressed = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, r) => {
    dressed(shader, r);
    shader.vertexShader = shader.vertexShader.replace(
      "#include <shadowmap_vertex>",
      `worldPosition.xyz += sunDir * vReach * ${GREEN.farSunny.toFixed(2)};
      #include <shadowmap_vertex>`,
    );
  };

  const shadow = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    side: THREE.DoubleSide,
  });
  shadow.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${facingPars(kinds)}`)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>\n${facing(kinds, true)}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${PICTURE}`)
      .replace("#include <map_fragment>", "diffuseColor.a = farTree().a;");
  };
  shadow.customProgramCacheKey = () => "farTrees";

  const quad = new THREE.PlaneGeometry(2, 2);
  return {
    eye,
    bulk: uniforms.bulk,
    shareAt(metres) {
      const gone = THREE.MathUtils.smoothstep(metres, from, to);
      const left = 1 + (woods - 1) * gone;
      return Math.min(1, left * (1 + GREEN.thinning.soft) + 1 / TURNS);
    },
    mesh({spots, looks, sphere}) {
      const g = new THREE.InstancedBufferGeometry();
      g.index = quad.index;
      g.setAttribute("position", quad.getAttribute("position"));
      g.setAttribute("normal", quad.getAttribute("normal"));
      g.setAttribute("tree", new THREE.InstancedBufferAttribute(spots, 4));
      g.setAttribute(
        "look",
        new THREE.InstancedBufferAttribute(looks, 4, true),
      );
      g.instanceCount = spots.length / 4;
      g.boundingSphere = sphere;
      const mesh = new THREE.Mesh(g, cheap ?? material);
      mesh.customDepthMaterial = shadow;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      return mesh;
    },
  };
}
