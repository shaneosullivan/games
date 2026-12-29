// Remembering, from one visit to the next, that the town was too much.
//
// When a phone runs out of memory it closes the page without a word, and
// Safari then opens it again by itself. So a note is made before the town is
// built and rubbed out once it is standing. If the note is still there next
// time, the last try never finished, and this one is to ask for less: and
// for less again, if that was too much as well. What it came down to is kept
// for good: that is where every visit after it begins.

const TRYING = "kinsale.trying";
/** When it was, from when that was only gone by for a week. Still read, for
 *  whoever has one and no level. */
const LIGHT = "kinsale.light";
/** How far down it has gone: see QUALITY in config.ts. 0 is not at all. */
const LEVEL = "kinsale.level";
const LAST = 2;

/** Whether this is a phone or a tablet. With a trackpad an iPad says that it
 *  has a mouse, and it always says that it is a Mac; but no Mac is touched. */
export function isTablet(): boolean {
  return (
    matchMedia("(hover: none)").matches ||
    (navigator.maxTouchPoints > 1 && /Mac|iP/.test(navigator.userAgent))
  );
}

/** Whether it is an iPad of the older shapes, up to the ninth generation:
 *  they have 3 GB or less, and nothing else gives them away. */
function isOldIpad(): boolean {
  const {width, height} = screen;
  const shape = `${Math.min(width, height)}x${Math.max(width, height)}`;
  return ["768x1024", "810x1080"].includes(shape) && isTablet();
}

/** localStorage throws where a browser has been told to keep nothing. */
function note(change: (s: Storage) => void): void {
  try {
    change(localStorage);
  } catch {
    // Then it cannot be remembered, and every try is a first try.
  }
}

function goDownFrom(s: Storage, level: number): void {
  s.setItem(LEVEL, String(Math.min(LAST, level + 1)));
  s.removeItem(TRYING);
}

/** How much less to ask for, from how the last tries went: 0 is no less. */
export function levelToTry(): number {
  let level = isOldIpad() ? 1 : 0;
  note(s => {
    const tried = s.getItem(TRYING);
    if (tried !== null) {
      goDownFrom(s, Number(tried) || 0);
    }
    const kept = s.getItem(LEVEL) ?? (s.getItem(LIGHT) === null ? 0 : 1);
    level = Math.min(LAST, Math.max(level, Number(kept) || 0));
  });
  return level;
}

/** The town is about to be built. Call what this gives back when it is up. */
export function trying(level: number): () => void {
  const done = (): void => {
    window.removeEventListener("pagehide", done);
    note(s => s.removeItem(TRYING));
  };
  note(s => s.setItem(TRYING, String(level)));
  // Somebody going elsewhere half way is not the same as it falling over.
  window.addEventListener("pagehide", done);
  return done;
}

/** It has fallen over now, and the page is still here to say so. Whether
 *  there is anything less to try. */
export function tooMuch(level: number): boolean {
  note(s => goDownFrom(s, level));
  return level < LAST;
}
