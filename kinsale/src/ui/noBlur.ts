// iOS 26 blurs the top of a page that is under the clock, unless what is fixed
// there suits it, and only a real phone can say what does. So these are the ones
// worth trying, for whoever is making the game to go through on one: which it is
// to be is then put in index.html, for `#no-blur`.

const TALL = "env(safe-area-inset-top)";
const WAYS = [
  ["as it is", ""],
  ["none", "display: none"],
  ["half black", `height: ${TALL}; background-color: rgba(0, 0, 0, 0.5)`],
  ["thin, black", "height: 12px; background-color: #000"],
  ["black", `height: ${TALL}; background-color: #000`],
  ["hidden", `height: ${TALL}; background-color: #000; visibility: hidden`],
  ["thin, touches through", "height: 12px; pointer-events: none"],
] as const;

const KEY = "kinsale.strip";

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
