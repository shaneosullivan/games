import * as THREE from "three";
import {dress} from "../render/lit";
import {thin} from "../render/rough";

// A kart, a car or a bicycle from far off: all of it in one shape, with its
// colours in the corners, and none of its small parts.
//
// Near to, each is some dozens of pieces, so that its wheels can turn and its
// paint can shine, and the four go-karts in their row were four in ten of all
// that was asked of the graphics card from a street two hundred metres away.

let stuff: THREE.MeshStandardMaterial | null = null;

/** The one that all of them are made of. */
function plain(): THREE.MeshStandardMaterial {
  stuff ??= dress(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.5,
      metalness: 0,
      // What was as thin as a pipe may have come out flat.
      side: THREE.DoubleSide,
      defines: {NO_FIGURE: ""},
    }),
  );
  return stuff;
}

const spot = new THREE.Vector3();
const shade = new THREE.Color();

/** `whole` has to know where its parts are in the world, and is taken to be at
 *  the middle of it. Nothing in the far one is smaller than `cube`, metres.
 *  `painted` is the colour that whatever has a picture on it mostly is. */
export function farOff(
  whole: THREE.Object3D,
  cube: number,
  painted: string | null,
): THREE.Mesh {
  const at: Array<number> = [];
  const faces: Array<number> = [];
  const colours: Array<number> = [];
  whole.traverseVisible(o => {
    if (!(o instanceof THREE.Mesh)) {
      return;
    }
    const {geometry, matrixWorld} = o;
    const made = o.material as THREE.MeshStandardMaterial;
    const rough = thin(geometry, cube / matrixWorld.getMaxScaleOnAxis());
    const {position, normal} = rough.attributes;
    const turned = new THREE.Matrix3().getNormalMatrix(matrixWorld);
    shade.copy(made.color);
    if (painted && made.map) {
      shade.multiply(new THREE.Color(painted));
    }
    const {index} = rough;
    const count = index ? index.count : position.count;
    for (let k = 0; k < count; k++) {
      const i = index ? index.getX(k) : k;
      spot.fromBufferAttribute(position, i).applyMatrix4(matrixWorld);
      at.push(spot.x, spot.y, spot.z);
      spot.fromBufferAttribute(normal, i).applyMatrix3(turned).normalize();
      faces.push(...spot.toArray().map(n => Math.round(n * 127)), 0);
      colours.push(
        ...shade.toArray().map(c => Math.round(Math.min(1, c) * 255)),
        255,
      );
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute("normal", new THREE.Int8BufferAttribute(faces, 4, true));
  g.setAttribute("color", new THREE.Uint8BufferAttribute(colours, 4, true));
  const mesh = new THREE.Mesh(g, plain());
  mesh.receiveShadow = true;
  return mesh;
}
