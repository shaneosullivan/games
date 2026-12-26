/** On every page of the site, so another game that shares things can use the
 *  same one. */
const USER = "chofter.user";
/** This one is never in a link, or whoever was sent one could throw the dog
 *  away. See api/_room.js. */
const KEY = "chofter.key";

/** Letters and figures: too many for anybody to guess. The same as makeId in
 *  api/share.js. */
function makeId(long: number): string {
  const letters = "abcdefghijklmnopqrstuvwxyz234567";
  return [...crypto.getRandomValues(new Uint8Array(long))]
    .map(b => letters[b % 32])
    .join("");
}

const mine = new Map<string, string>();

function kept(name: string, long: number): string {
  let it = mine.get(name) ?? "";
  if (!it) {
    try {
      it = localStorage.getItem(name) ?? "";
      if (!new RegExp(`^[a-z0-9]{${long}}$`).test(it)) {
        it = makeId(long);
        localStorage.setItem(name, it);
      }
    } catch {
      // Nowhere to keep it, in a private window say. It lasts until the page
      // is closed.
      it ||= makeId(long);
    }
    mine.set(name, it);
  }
  return it;
}

/** Who is playing: a number out of a hat, made the first time it is needed and
 *  kept on this tablet. It says nothing about anybody. */
export const userId = (): string => kept(USER, 20);

/** What has to go with anything that only they can do. */
export const asMe = (): Record<string, string> => ({
  "x-user": userId(),
  "x-key": kept(KEY, 32),
});

/** Somebody else, from now on: for when this one is locked with another key. */
export function startOver(): void {
  for (const name of [USER, KEY]) {
    mine.delete(name);
    try {
      localStorage.removeItem(name);
    } catch {
      // There was nowhere to keep it.
    }
  }
}
