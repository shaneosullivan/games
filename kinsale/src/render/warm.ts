import * as THREE from "three";

/**
 * Gets the graphics card ready for a model that came after the town was built.
 *
 * Otherwise that is done the first time it comes into view, in the middle of a
 * picture: everything stops while its programs are made, and again while its
 * pictures are sent. Its programs are made off to one side here, and its
 * pictures go one to a frame, no bigger than `most` dots across.
 */
export async function warm(
  renderer: THREE.WebGLRenderer,
  thing: THREE.Object3D,
  camera: THREE.Camera,
  scene: THREE.Scene,
  into: THREE.WebGLRenderTarget,
  most: number,
): Promise<void> {
  const pictures = new Set<THREE.Texture>();
  thing.traverse(o => {
    if (o instanceof THREE.Mesh) {
      for (const material of [o.material].flat() as Array<THREE.Material>) {
        for (const value of Object.values(material)) {
          if (value instanceof THREE.Texture && !value.isRenderTargetTexture) {
            pictures.add(value);
          }
        }
      }
    }
  });
  for (const picture of pictures) {
    shrink(picture, most);
  }
  // A program is made for what it draws into, so it has to be told which.
  const was = renderer.getRenderTarget();
  renderer.setRenderTarget(into);
  const ready = renderer.compileAsync(thing, camera, scene);
  renderer.setRenderTarget(was);
  for (const picture of pictures) {
    await new Promise(requestAnimationFrame);
    if (picture.image) {
      renderer.initTexture(picture);
    }
  }
  await ready;
}

/** Only ones that came with a model, and have not been sent yet. */
function shrink(picture: THREE.Texture, most: number): void {
  const from = picture.image as unknown;
  if (!(from instanceof ImageBitmap)) {
    return;
  }
  const by = most / Math.max(from.width, from.height);
  if (by >= 1) {
    return;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(from.width * by);
  canvas.height = Math.round(from.height * by);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return;
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(from, 0, 0, canvas.width, canvas.height);
  picture.image = canvas;
  picture.needsUpdate = true;
  from.close();
}
