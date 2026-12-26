import * as THREE from "three";
import {GLTFExporter} from "three/examples/jsm/exporters/GLTFExporter.js";
import {gzipSync} from "three/examples/jsm/libs/fflate.module.js";
import {mergeVertices} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type {Dog} from "../dog/dog";

/** What the page has to know about a dog that is not in the shape of it. */
export interface About {
  breed: string;
  /** What whoever shared it called it, or nothing. */
  called?: string;
  curl: number;
  drape: number;
  cords: number;
}

/** What the parts are called in the file. */
export const NAMES = {coat: "coat", ropes: "ropes"} as const;

/** What each hair needs, besides what every model has. In a file these begin
 *  with an underscore. */
const HAIR = ["outward", "lie", "hair", "state", "trimmed"] as const;

/** Gives the hair in a file its own names back. */
export function hairIn(geo: THREE.BufferGeometry): void {
  for (const name of HAIR) {
    geo.setAttribute(name, geo.getAttribute(`_${name}`));
    geo.deleteAttribute(`_${name}`);
  }
}

/** Things that are always between -1 and 1, and do in two bytes; or in one,
 *  if they are never less than nought and nobody would see the difference. */
const SHORT = ["normal", "outward", "lie"];
const LONG = ["color", "skinWeight"];
const TINY = ["state", "condition", "trimmed"];

/**
 * The same shapes in a third of the room or less. A pair of wings is fifty
 * thousand triangles that share nearly all of their corners, and a dog can
 * have on thirty things.
 */
class Squash {
  /** What has been seen already, since two crowns are the same crown. */
  private readonly seen = new Map<string, THREE.BufferAttribute>();
  private readonly was: Array<[THREE.Mesh, THREE.BufferGeometry]> = [];

  private once(attribute: THREE.BufferAttribute): THREE.BufferAttribute {
    const {buffer, byteOffset, byteLength} = attribute.array as Float32Array;
    const bytes = new Uint8Array(buffer, byteOffset, byteLength);
    let sum = 2166136261;
    let other = 5381;
    for (const b of bytes) {
      sum = Math.imul(sum ^ b, 16777619);
      other = (Math.imul(other, 33) + b) | 0;
    }
    const key = [byteLength, attribute.itemSize, sum, other].join();
    const same = this.seen.get(key);
    if (!same) {
      this.seen.set(key, attribute);
    }
    return same ?? attribute;
  }

  private smaller(
    name: string,
    from: THREE.BufferAttribute,
  ): THREE.BufferAttribute {
    const to = SHORT.includes(name)
      ? new Int16Array(from.array.length)
      : LONG.includes(name)
        ? new Uint16Array(from.array.length)
        : TINY.includes(name)
          ? new Uint8Array(from.array.length)
          : null;
    if (!to || from.normalized) {
      return from;
    }
    const most =
      to instanceof Int16Array
        ? 32767
        : to instanceof Uint16Array
          ? 65535
          : 255;
    const least = to instanceof Int16Array ? -1 : 0;
    for (let i = 0; i < to.length; i++) {
      to[i] = Math.round(THREE.MathUtils.clamp(from.array[i], least, 1) * most);
    }
    return new THREE.BufferAttribute(to, from.itemSize, true);
  }

  add(mesh: THREE.Mesh): void {
    const whole = mesh.geometry;
    const from = whole.index ? whole : mergeVertices(whole, 1e-4);
    const geo = new THREE.BufferGeometry();
    geo.index = from.index && this.once(from.index);
    for (const [name, attribute] of Object.entries(from.attributes)) {
      geo.setAttribute(
        name,
        this.once(this.smaller(name, attribute as THREE.BufferAttribute)),
      );
    }
    this.was.push([mesh, whole]);
    mesh.geometry = geo;
  }

  undo(): void {
    this.was.forEach(([mesh, whole]) => (mesh.geometry = whole));
  }
}

/**
 * The dog as a model that anything can open, with its bones in it.
 *
 * Fur is not something a file can hold. So the skin goes in as it is, with all
 * that is known about each hair alongside, and the page that shows it grows the
 * hair again. The dog could not be made again from its breed instead: the next
 * time a breed was improved, every haircut anybody had shared would be on the
 * wrong dog.
 */
export async function pack(dog: Dog, called = ""): Promise<ArrayBuffer> {
  const {group, look, breed} = dog;
  const back = dog.sitForModel();
  const about: About = {
    breed: breed.name,
    called,
    curl: look.uCurl.value,
    drape: look.uDrape.value,
    cords: look.uCords.value,
  };
  group.userData = about;
  const squash = new Squash();
  group.traverseVisible(o => {
    if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
      squash.add(o as THREE.Mesh);
    }
  });
  const warn = console.warn;
  try {
    // It minds about paints it does not know, all of which are put back on by
    // the page.
    console.warn = () => {};
    // Everything but the pictures is written down before this first waits, so
    // the dog can go about its business meanwhile.
    const written = new GLTFExporter().parseAsync(group, {binary: true});
    squash.undo();
    back();
    return (await written) as ArrayBuffer;
  } finally {
    console.warn = warn;
    group.userData = {};
  }
}

/** Sends it off, and says what it was called. */
export async function send(
  photo: string,
  model: ArrayBuffer,
  user: string,
): Promise<string> {
  const picture = await (await fetch(photo)).blob();
  const long = new DataView(new ArrayBuffer(4));
  long.setUint32(0, picture.size, true);
  const answer = await fetch("/api/share", {
    method: "POST",
    headers: {"content-type": "application/octet-stream", "x-user": user},
    // Zipped, or a dog with everything on would be more than Vercel takes. Not
    // by the browser, which on an old iPad does not know how.
    body: new Blob([long, picture, gzipSync(new Uint8Array(model))]),
  });
  if (!answer.ok) {
    throw new Error(`sharing: ${answer.status}`);
  }
  return ((await answer.json()) as {id: string}).id;
}

/** Bits of the look of a thing that a file leaves out. */
export function shiny(mat: THREE.Material): void {
  if (mat instanceof THREE.MeshStandardMaterial && mat.map) {
    mat.envMapIntensity = 0.5;
  }
}
