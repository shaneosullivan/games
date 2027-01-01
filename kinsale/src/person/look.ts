// What the person in the game looks like: everything there is to choose, and
// the keeping of what was chosen.

/** A new one goes on the end: what was chosen is kept as a place in the list. */
export const HAIR = [
  "Short",
  "Swept",
  "Curly",
  "Bob",
  "Long",
  "Ponytail",
  "Bun",
  "Bunches",
  "None",
  "Mullet",
] as const;
/** With "None" there is nobody to be seen, and nothing about them to work out:
 *  only somewhere to look from. */
export const BODIES = ["Male", "Female", "None"] as const;
export const EXTRAS = ["None", "Glasses", "Freckles", "Beard", "Cape"] as const;
export const BOTTOMS = ["Trousers", "Shorts", "Skirt"] as const;
export const HEIGHTS = ["Small", "Medium", "Tall"] as const;

export const SKINS = [
  0xffe0c8, 0xf7cba6, 0xe5ac7e, 0xc98a5b, 0x9c6239, 0x6b3f25, 0x452818,
];
export const HAIR_COLOURS = [
  0x1b1614, 0x4a2c1b, 0x8a532a, 0xc4562a, 0xe8bd62, 0xb9bcc2, 0xf06aa8,
  0x3d8fe0, 0x7a4fd0,
];
export const EYE_COLOURS = [0x5b3517, 0x2b7fd4, 0x2f9e5b, 0x8a6a1e, 0x7b4fc4];
export const CLOTHES = [
  0xe8433f, 0xf5862b, 0xf6c632, 0x35b04a, 0x1fb5b0, 0x2b74e0, 0x7d4ad6,
  0xee5fa7, 0xf4f4f2, 0x2a2d36, 0x7a4a28,
];

/** What there is to put on for riding: only a helmet to begin with, over their
 *  own clothes, and then whichever of the rest is picked. */
export const OUTFITS = ["western", "jumping", "racing"] as const;
export type Outfit = (typeof OUTFITS)[number];
export type Kit = "helmet" | Outfit;

/** Each is a place in the list of the same sort of thing above. */
/** The colour of what is worn for racing, if they have not one of their own. */
export const SILKS = 0xffab12;

export interface Look {
  body: number;
  skin: number;
  hair: number;
  hairColour: number;
  eyes: number;
  extra: number;
  height: number;
  top: number;
  bottoms: number;
  bottomsColour: number;
  shoes: number;
  /** The colour of what they race in: only the others in a race have one. */
  silks?: number;
}

type Listed = Exclude<keyof Look, "silks">;
const COUNTS: Readonly<Record<Listed, number>> = {
  body: BODIES.length,
  skin: SKINS.length,
  hair: HAIR.length,
  hairColour: HAIR_COLOURS.length,
  eyes: EYE_COLOURS.length,
  extra: EXTRAS.length,
  height: HEIGHTS.length,
  top: CLOTHES.length,
  bottoms: BOTTOMS.length,
  bottomsColour: CLOTHES.length,
  shoes: CLOTHES.length,
};

const FIRST: Readonly<Look> = {
  // How everybody was before there was a choice.
  body: 1,
  skin: 1,
  hair: 1,
  hairColour: 2,
  eyes: 1,
  extra: 0,
  height: 1,
  top: 3,
  bottoms: 1,
  bottomsColour: 9,
  shoes: 1,
};

const KEPT = "kinsale.person";

/** One that can be made, out of whatever was kept, or came from somebody else. */
export function tidyLook(said: unknown): Look {
  const look = {...FIRST};
  const was = (said ?? {}) as Partial<Look>;
  for (const key of Object.keys(COUNTS) as Array<Listed>) {
    const n = was[key];
    // The lists may have got shorter since it was kept.
    if (Number.isInteger(n) && n! >= 0 && n! < COUNTS[key]) {
      look[key] = n!;
    }
  }
  return look;
}

export function keptLook(): Look {
  try {
    return tidyLook(JSON.parse(localStorage.getItem(KEPT) ?? "{}"));
  } catch {
    // Nothing kept, or nothing that can be read: as if it were the first time.
    return {...FIRST};
  }
}

export function keepLook(look: Look): void {
  try {
    localStorage.setItem(KEPT, JSON.stringify(look));
  } catch {
    // Not allowed to keep anything. It lasts until the page is closed.
  }
}

export const bodiless = (look: Look): boolean => BODIES[look.body] === "None";

/** The same, but with nobody to be seen, or with somebody. */
export function seenOrNot(look: Look, unseen: boolean): Look {
  return bodiless(look) === unseen
    ? look
    : {...look, body: unseen ? BODIES.indexOf("None") : FIRST.body};
}

/** Always somebody: a surprise with nobody in it is not much of one. */
export function anyLook(): Look {
  const look = {...FIRST};
  for (const key of Object.keys(COUNTS) as Array<Listed>) {
    look[key] = Math.floor(Math.random() * COUNTS[key]);
  }
  look.body = Math.floor(Math.random() * BODIES.indexOf("None"));
  return look;
}
