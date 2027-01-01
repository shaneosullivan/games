import {BOX} from "../config";

// What was going on when the game last stopped, for the debug card. A phone
// that closes the page or freezes it says nothing to it, and there is nobody
// there to ask: so a line is written down every second, and whatever goes
// wrong, and it is read the next time that the game is opened.

const KEY = "kinsale.box";

interface Kept {
  began: string;
  /** Seconds it had been up when this was written. */
  up: number;
  how: string;
  /** Whether they had gone away from it, or it ended by itself. */
  left: boolean;
  events: Array<string>;
}

const now: Kept = {
  began: new Date().toISOString(),
  up: 0,
  how: "loading",
  left: false,
  events: [],
};
let before: Kept | null = null;

function write(): void {
  now.up = Math.round(performance.now() / 1000);
  try {
    localStorage.setItem(KEY, JSON.stringify(now));
  } catch {
    // Nothing may be kept, and so there is nothing to read next time.
  }
}

let latest = "";

/** Something worth knowing about. */
export function happened(what: string): void {
  // One that comes with every picture is only worth saying once.
  if (what === latest) {
    return;
  }
  latest = what;
  now.events.push(`${(performance.now() / 1000).toFixed(1)}s ${what}`);
  if (now.events.length > BOX.events) {
    // How it began is worth keeping as well as how it ended.
    now.events.splice(4, 1);
  }
  write();
}

/** `how` is asked every second how it is going. */
export function keepBox(how: () => string): void {
  setInterval(() => {
    now.how = how();
    write();
  }, BOX.every);
}

export function openBox(): void {
  try {
    before = JSON.parse(localStorage.getItem(KEY) ?? "null") as Kept | null;
  } catch {
    before = null;
  }
  window.addEventListener("error", e =>
    happened(`error: ${e.message} (${e.lineno}:${e.colno})`),
  );
  window.addEventListener("unhandledrejection", e =>
    happened(`rejected: ${String(e.reason)}`),
  );
  const away = (left: boolean): void => {
    now.left = left;
    happened(left ? "put away" : "back");
  };
  window.addEventListener("pagehide", () => away(true));
  document.addEventListener("visibilitychange", () => away(document.hidden));
  write();
}

export function boxReport(): Array<string> {
  const say = (k: Kept): Array<string> => [
    `  ${k.how}`,
    ...k.events.map(e => `    ${e}`),
  ];
  return [
    "This visit:",
    ...say(now),
    ...(before
      ? [
          `The one before: ${before.began}, ${before.up} s, ${before.left ? "they left" : "ENDED BY ITSELF"}`,
          ...say(before),
        ]
      : ["No visit before"]),
  ];
}
