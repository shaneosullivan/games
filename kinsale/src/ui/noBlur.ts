// iOS 26 blurs the top of a page that is under the clock, unless what is fixed
// there suits it, and only a real phone can say what does. So these are the ones
// worth trying, and none but the last can be seen, for whoever is making the game to go through on one: which it is
// to be is then put in index.html, for `#no-blur`.

const BARE = "-webkit-mask-image: none; mask-image: none";
const WAYS = [
  ["as it is", ""],
  ["none", "display: none"],
  ["blended away", `${BARE}; mix-blend-mode: screen`],
  ["filtered away", `${BARE}; filter: opacity(0)`],
  ["cut away", `${BARE}; clip-path: inset(0 0 100% 0)`],
  ["black, to compare", BARE],
] as const;

const KEY = "kinsale.noBlur";

function kept(): number {
  try {
    return Number(localStorage.getItem(KEY)) || 0;
  } catch {
    return 0;
  }
}

let at = 0;

function put(): string {
  const [name, how] = WAYS[at] ?? WAYS[0];
  const strip = document.getElementById("no-blur");
  if (strip) {
    strip.style.cssText = how;
  }
  return `${at + 1}/${WAYS.length} ${name}`;
}

/** As it was left, and what it is called. */
export function stripAsLeft(): string {
  at = kept();
  return put();
}

/** The next of them, and what that is called. */
export function nextStrip(): string {
  at = (at + 1) % WAYS.length;
  try {
    localStorage.setItem(KEY, String(at));
  } catch {
    // Then it is only until the page is opened again.
  }
  return put();
}
