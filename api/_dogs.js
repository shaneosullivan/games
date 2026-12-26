import {NotSetUp} from "./_r2.js";

/**
 * What a shared dog is called.
 *
 * Whoever shared it has a folder, and the dog has a name in it: both are twenty
 * random letters and figures, so nobody comes across one by guessing. The id in
 * a link is the two of them, with a dash between.
 */
export const USER = /^[a-z0-9]{20}$/;
const ID = /^([a-z0-9]{20})-([a-z0-9]{20})$/;

/** Everything there is to a dog, and what kind of file each is. A dog has a
 *  recipe, or if it was shared before there were any, a model. */
export const FILES = {
  photo: {ends: "jpg", type: "image/jpeg"},
  recipe: {ends: "dog", type: "application/octet-stream"},
  model: {ends: "glb", type: "model/gltf-binary"},
};

/** Where in the bucket it is kept, or null if that is not an id. */
export function place(id, file) {
  const parts = ID.exec(id);
  return parts && Object.hasOwn(FILES, file)
    ? `${parts[1]}/${parts[2]}.${FILES[file].ends}`
    : null;
}

export const say = (status, words) =>
  Response.json(words, {status, headers: {"cache-control": "no-store"}});

/** What went wrong is for the log. It is no use to a child. */
export function sorry(error) {
  console.error(error);
  return say(error instanceof NotSetUp ? 503 : 502, {error: "not working"});
}
