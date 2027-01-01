import * as THREE from "three";

/** What draws it all, on a canvas of its own in `app`. */
export function buildRenderer(app: HTMLElement): THREE.WebGLRenderer {
  // No smoothing of edges here: that is done in render/picture.ts, on the
  // picture before it is fitted to the screen.
  const renderer = new THREE.WebGLRenderer({
    antialias: false,
    powerPreference: "high-performance",
  });
  app.appendChild(renderer.domElement);
  renderer.info.autoReset = false;
  // Asking whether each of them was right means waiting for it.
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  return renderer;
}
