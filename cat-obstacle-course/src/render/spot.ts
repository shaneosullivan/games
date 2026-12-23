import * as THREE from "three";

function picture(): THREE.Texture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  if (!g) {
    throw new Error("no 2d context for the shadow");
  }
  const mid = size / 2;
  const fade = g.createRadialGradient(mid, mid, 0, mid, mid, mid);
  fade.addColorStop(0, "rgba(35,18,8,.62)");
  fade.addColorStop(0.45, "rgba(35,18,8,.4)");
  fade.addColorStop(1, "rgba(35,18,8,0)");
  g.fillStyle = fade;
  g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

let map: THREE.Texture | null = null;

/** A soft dark spot, to lie on the floor under something. */
export function softSpot(w: number, depth: number): THREE.Mesh {
  map ??= picture();
  const flat = new THREE.PlaneGeometry(w, depth);
  flat.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(
    flat,
    new THREE.MeshBasicMaterial({map, transparent: true, depthWrite: false}),
  );
  mesh.renderOrder = 2;
  return mesh;
}
