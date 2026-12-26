/** On every page of the site, so another game that shares things can use the
 *  same one. */
const KEY = "chofter.user";

/** Twenty letters and figures: too many for anybody to guess one. The same as
 *  makeId in api/share.js. */
function makeId(): string {
  const letters = "abcdefghijklmnopqrstuvwxyz234567";
  return [...crypto.getRandomValues(new Uint8Array(20))]
    .map(b => letters[b % 32])
    .join("");
}

let mine = "";

/** Who is playing: a number out of a hat, made the first time it is needed and
 *  kept on this tablet. It says nothing about anybody. */
export function userId(): string {
  if (!mine) {
    try {
      mine = localStorage.getItem(KEY) ?? "";
      if (!/^[a-z0-9]{20}$/.test(mine)) {
        mine = makeId();
        localStorage.setItem(KEY, mine);
      }
    } catch {
      // Nowhere to keep it, in a private window say. It lasts until the page
      // is closed.
      mine ||= makeId();
    }
  }
  return mine;
}
