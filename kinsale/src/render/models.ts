import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import type {GLTF} from "three/examples/jsm/loaders/GLTFLoader.js";

/** The files that have been sent for and not opened yet. */
const coming = new Map<string, Promise<ArrayBuffer | null>>();

/** Downloads one that will be wanted. It is not opened until it is, as a car is
 *  a quarter of a megabyte in its file and sixteen out of it. */
export function sendFor(url: string): void {
  if (!coming.has(url)) {
    coming.set(
      url,
      fetch(url)
        .then(res => (res.ok ? res.arrayBuffer() : null))
        .catch(() => null),
    );
  }
}

/** Opens a model, and downloads it first if it has not been sent for. */
export async function openModel(url: string): Promise<GLTF> {
  const sent = coming.get(url);
  coming.delete(url);
  const file = await sent;
  const loader = new GLTFLoader();
  // All of it is in the one file, so there is nowhere else to look.
  return file ? loader.parseAsync(file, "") : loader.loadAsync(url);
}
