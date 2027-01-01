import {TOGETHER} from "../config";
import {t} from "../core/words";

// What to call somebody, for the others to see. Everybody has a made up name to
// begin with, so that nobody has to type one, or puts their own where they would
// rather not.

const KEPT = "kinsale.name";

const LIKE = [
  "Salty",
  "Windy",
  "Brave",
  "Merry",
  "Speedy",
  "Sunny",
  "Lucky",
  "Mighty",
  "Jolly",
  "Clever",
  "Sneaky",
  "Golden",
];
const WHAT = [
  "Seagull",
  "Lobster",
  "Dolphin",
  "Puffin",
  "Mackerel",
  "Pirate",
  "Captain",
  "Otter",
  "Crab",
  "Seal",
  "Heron",
  "Sailor",
];

const any = (words: ReadonlyArray<string>): string =>
  t(words[Math.floor(Math.random() * words.length)]);

export const inventName = (): string => `${any(LIKE)} ${any(WHAT)}`;

/** Held to what there is room for over somebody's head, whoever sent it. */
export const tidyName = (said: unknown): string =>
  typeof said === "string"
    ? [...said.replace(/[\s\u0000-\u001f\u007f]+/g, " ").trim()]
        .slice(0, TOGETHER.name)
        .join("")
    : "";

let own = "";

/** Their own; or one made up there and then, which is theirs from now on. */
export function myName(): string {
  try {
    own ||= tidyName(localStorage.getItem(KEPT));
  } catch {
    // Not allowed to look. It is a new one each time.
  }
  if (!own) {
    chooseName(inventName());
  }
  return own;
}

/** Rubbed out altogether, they are left with the one that they had. */
export function chooseName(name: string): void {
  own = tidyName(name) || own;
  try {
    localStorage.setItem(KEPT, own);
  } catch {
    // It lasts until the page is closed.
  }
}
