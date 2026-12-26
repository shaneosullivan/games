import {DYES} from "./config";

type DyeId = (typeof DYES)[number]["id"];

/** Something to turn a dog into. Only ever made of cans that are on the board
 *  and things that are in the dressing-up box, so it can always be done. */
export interface Challenge {
  kind: "creature" | "colours";
  name: string;
  /** A picture of it. A set of colours is its own picture. */
  face?: string;
  hint: string;
  dyes: ReadonlyArray<DyeId>;
}

const creature = (
  face: string,
  name: string,
  hint: string,
  ...dyes: Array<DyeId>
): Challenge => ({kind: "creature", face, name, hint, dyes});

const colours = (name: string, ...dyes: Array<DyeId>): Challenge => ({
  kind: "colours",
  name,
  hint: "Use only these colours. Put them anywhere you like!",
  dyes,
});

export const CHALLENGES: ReadonlyArray<Challenge> = [
  creature(
    "🐉",
    "a dragon",
    "Zigzags look like scales. Add wings!",
    "green",
    "red",
    "yellow",
  ),
  creature(
    "🦄",
    "a unicorn",
    "A party hat makes a very good horn.",
    "white",
    "pink",
    "violet",
    "blue",
  ),
  creature(
    "🐯",
    "a tiger",
    "Orange all over, then black stripes.",
    "orange",
    "black",
    "white",
  ),
  creature(
    "🦓",
    "a zebra",
    "White first, then lots of black stripes.",
    "white",
    "black",
  ),
  creature(
    "🐝",
    "a bumblebee",
    "Yellow and black stripes, and wings.",
    "yellow",
    "black",
  ),
  creature(
    "👽",
    "an alien",
    "There is an alien headband to put on.",
    "green",
    "violet",
  ),
  creature(
    "🐼",
    "a panda",
    "Black legs, black ears and black round the eyes.",
    "white",
    "black",
  ),
  creature(
    "🦁",
    "a lion",
    "Grow a big shaggy mane and shave the rest.",
    "yellow",
    "orange",
    "brown",
  ),
  creature(
    "🐰",
    "a bunny",
    "Bunny ears, and make it very fluffy.",
    "white",
    "pink",
  ),
  creature(
    "🐸",
    "a frog",
    "Shave it smooth, then paint it green.",
    "green",
    "yellow",
  ),
  creature(
    "🦩",
    "a flamingo",
    "Pink, pink, pink! Try a tutu.",
    "pink",
    "peach",
    "black",
  ),
  creature(
    "🐞",
    "a ladybird",
    "Red all over with black spots.",
    "red",
    "black",
  ),
  creature(
    "🦚",
    "a peacock",
    "Blue in front and green behind.",
    "blue",
    "green",
    "violet",
  ),
  creature(
    "🐧",
    "a penguin",
    "Black back, white tummy, orange feet.",
    "black",
    "white",
    "orange",
  ),
  creature(
    "🦊",
    "a fox",
    "Orange with a white tip on the tail.",
    "orange",
    "white",
    "black",
  ),
  creature(
    "🐱",
    "a cat",
    "Cat ears! Then stripes or patches.",
    "brown",
    "orange",
    "white",
  ),
  creature(
    "🦒",
    "a giraffe",
    "Yellow with big brown patches.",
    "yellow",
    "brown",
  ),
  creature(
    "🐑",
    "a sheep",
    "Grow the hair as big as it will go.",
    "white",
    "black",
  ),
  creature(
    "🧜",
    "a mermaid",
    "Zigzag scales on the back half, and pearls.",
    "blue",
    "green",
    "violet",
  ),
  creature(
    "🔥",
    "a phoenix",
    "Red to orange to yellow, and wings.",
    "red",
    "orange",
    "yellow",
  ),
  creature(
    "👻",
    "a ghost",
    "White all over, and as fluffy as can be.",
    "white",
  ),
  creature(
    "🧙",
    "a wizard",
    "A wizard hat, a cape and a long beard.",
    "indigo",
    "violet",
    "yellow",
  ),
  creature(
    "🦖",
    "a dinosaur",
    "Leave a stripe of long hair down its back.",
    "green",
    "brown",
    "orange",
  ),
  creature(
    "❄️",
    "a snow monster",
    "Long shaggy hair, white and icy blue.",
    "white",
    "blue",
  ),
  creature(
    "🐘",
    "an elephant",
    "Grey all over, with short smooth hair.",
    "grey",
    "pink",
  ),
  creature(
    "🐺",
    "a wolf",
    "Grey on top, white underneath, and shaggy.",
    "grey",
    "white",
    "black",
  ),
  colours("Stormy night", "grey", "indigo", "black", "white"),
  colours("Sunset", "red", "orange", "pink", "violet"),
  colours("Under the sea", "blue", "indigo", "green", "white"),
  colours("Ice cream", "pink", "white", "brown"),
  colours("Peaches and cream", "peach", "white", "pink"),
  colours("Forest", "green", "brown", "yellow"),
  colours("Outer space", "black", "indigo", "violet", "white"),
  colours("Bumble", "yellow", "black"),
  colours("Berries", "red", "violet", "pink"),
  colours("Watermelon", "green", "pink", "black", "white"),
  colours("Galaxy", "blue", "violet", "pink", "black"),
  colours("Autumn leaves", "red", "orange", "yellow", "brown"),
  colours("Rainbow", "red", "orange", "yellow", "green", "blue", "violet"),
];

/** The same one all day long on every tablet, and a new one after midnight. */
export function today(now = new Date()): Challenge {
  const day = Math.floor(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000,
  );
  // Steps through every one before any comes round again: 23 and the number of
  // them share nothing.
  return CHALLENGES[(day * 23) % CHALLENGES.length];
}

/** Any of a kind but the one it is now. */
export function another(kind: Challenge["kind"], not: Challenge): Challenge {
  const some = CHALLENGES.filter(c => c.kind === kind && c !== not);
  return some[Math.floor(Math.random() * some.length)];
}
