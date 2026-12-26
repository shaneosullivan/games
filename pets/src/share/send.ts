import {ALBUM} from "../config";
import {asMe, startOver} from "./user";

/** Why it could not be shared, if there is something to be done about it:
 *  they have as many as they can have, or everybody does. */
export class NoRoom extends Error {
  constructor(readonly mine: boolean) {
    super("no room");
  }
}

/** The photograph as it is kept for others to see. Nobody could tell it from
 *  the one in the gallery, and it is two thirds of the size. */
async function lighter(photo: string): Promise<Blob> {
  const img = new Image();
  img.src = photo;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  c.getContext("2d")!.drawImage(img, 0, 0);
  return new Promise((yes, no) =>
    c.toBlob(
      blob => (blob ? yes(blob) : no(new Error("no picture"))),
      "image/jpeg",
      ALBUM.sent,
    ),
  );
}

/** Sends a dog off, and says what it was called. */
export async function send(
  photo: string,
  recipe: Uint8Array<ArrayBuffer>,
): Promise<string> {
  const picture = await lighter(photo);
  const long = new DataView(new ArrayBuffer(4));
  long.setUint32(0, picture.size, true);
  const go = (): Promise<Response> =>
    fetch("/api/share", {
      method: "POST",
      headers: {"content-type": "application/octet-stream", ...asMe()},
      body: new Blob([long, picture, recipe]),
    });
  let answer = await go();
  if (answer.status === 423) {
    // The folder is locked with a key that is not this one, which is lost.
    startOver();
    answer = await go();
  }
  if (answer.status === 409 || answer.status === 507) {
    throw new NoRoom(answer.status === 409);
  }
  if (!answer.ok) {
    throw new Error(`sharing: ${answer.status}`);
  }
  return ((await answer.json()) as {id: string}).id;
}

/** Takes one down again, so that the link goes nowhere. */
export async function unsend(id: string): Promise<void> {
  const answer = await fetch(`/api/unshare?id=${id}`, {
    method: "POST",
    headers: asMe(),
  });
  if (!answer.ok) {
    throw new Error(`taking down: ${answer.status}`);
  }
}
