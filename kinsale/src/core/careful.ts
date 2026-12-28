// Remembering, from one visit to the next, that the town was too much.
//
// When a phone runs out of memory it closes the page without a word, and
// Safari then opens it again by itself. So a note is made before the town is
// built and rubbed out once it is standing. If the note is still there next
// time, the last try never finished, and this one is to ask for less.

const TRYING = "kinsale.trying";
const LIGHT = "kinsale.light";

/** How long to go on asking for less, before seeing if it is still needed:
 *  the device may only have been busy. */
const FOR = 7 * 24 * 3600 * 1000;

/** localStorage throws where a browser has been told to keep nothing. */
function note(change: (s: Storage) => void): void {
  try {
    change(localStorage);
  } catch {
    // Then it cannot be remembered, and every try is a first try.
  }
}

/** Whether the last try, or one not long ago, never finished. */
export function wasTooMuch(): boolean {
  let light = false;
  note(s => {
    if (s.getItem(TRYING)) {
      s.setItem(LIGHT, String(Date.now()));
      s.removeItem(TRYING);
    }
    light = Date.now() - Number(s.getItem(LIGHT) ?? 0) < FOR;
  });
  return light;
}

/** The town is about to be built. Call what this gives back when it is up. */
export function trying(): () => void {
  const done = (): void => {
    window.removeEventListener("pagehide", done);
    note(s => s.removeItem(TRYING));
  };
  note(s => s.setItem(TRYING, "1"));
  // Somebody going elsewhere half way is not the same as it falling over.
  window.addEventListener("pagehide", done);
  return done;
}

/** It has fallen over now, and the page is still here to say so. */
export function tooMuch(): void {
  note(s => s.setItem(LIGHT, String(Date.now())));
}
