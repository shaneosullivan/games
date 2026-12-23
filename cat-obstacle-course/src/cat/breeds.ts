import type {Figure} from "./figure";

/**
 * The cats you can be. One skeleton and one set of moves between them: what
 * differs is the figure, the coat, the eyes and the trimmings.
 */
export interface Breed {
  id: string;
  name: string;
  /** Which markings: see growCoat. */
  pattern: "swirled" | "tiger" | "points" | "mitted" | "plain";
  /** The back, and the lighter sides. */
  back: number;
  side: number;
  /** Stripes, or the dark of the ears, mask, legs and tail. */
  mark: number;
  /** Tummy, chin and paws. */
  pale: number;
  /** Inside the ears. */
  ear: number;
  /** From the pupil out to the rim. */
  eyes: readonly [string, string, string, string];
  lid: number;
  nose: number;
  mouth: number;
  collar: number;
  /** How long its fur is, against how it was first drawn. */
  shaggy: number;
  /** How wide and how tall its ears are. */
  ears: readonly [number, number];
  figure: Figure;
}

const BLUE = ["#bfe8ff", "#6fbdf2", "#2f7fd0", "#123a6b"] as const;
const GOLD = ["#ffe98a", "#f2c12e", "#c98412", "#4a2a06"] as const;

export const BREEDS: ReadonlyArray<Breed> = [
  {
    // The family's own cat: marked as in their drawing of it, and the ginger
    // measured off its photograph as that looks on the bedroom wall.
    id: "ginger",
    name: "Ginger cat",
    pattern: "swirled",
    back: 0xb8803c,
    side: 0xd0984e,
    mark: 0x7a4618,
    pale: 0xfffaf3,
    ear: 0xf6ded4,
    eyes: ["#eefab8", "#c3e67c", "#7db64c", "#27491d"],
    lid: 0xcf9a56,
    nose: 0xdb7f7c,
    mouth: 0x6b3526,
    collar: 0x1379b8,
    shaggy: 1.45,
    ears: [1, 1],
    figure: {
      build: [1, 1, 1],
      body: 0.016,
      neck: 0.014,
      legs: 0,
      paws: 0,
      tail: 0.068,
      cheeks: 0,
    },
  },
  {
    id: "tiger",
    name: "Baby tiger",
    pattern: "tiger",
    back: 0xd8650c,
    side: 0xf08a1e,
    mark: 0x120a06,
    pale: 0xfff6e6,
    ear: 0xe9c3ae,
    eyes: GOLD,
    lid: 0xe8882c,
    nose: 0xd9776c,
    mouth: 0x3a1d14,
    collar: 0x2f9e44,
    shaggy: 1.12,
    // Round little ears are most of what says tiger and not cat.
    ears: [1.3, 0.56],
    figure: {
      build: [1.13, 1.05, 1.05],
      body: 0.022,
      neck: 0.02,
      legs: 0.018,
      paws: 0.03,
      tail: 0.01,
      cheeks: 0.03,
    },
  },
  {
    id: "ragdoll",
    name: "Ragdoll",
    pattern: "mitted",
    back: 0xcdb79d,
    side: 0xece0cd,
    mark: 0x35231a,
    pale: 0xfffaf2,
    ear: 0xd9a79c,
    eyes: BLUE,
    lid: 0x7d6351,
    nose: 0xd98f8b,
    mouth: 0x6b4a3c,
    collar: 0xc2417c,
    shaggy: 1.55,
    ears: [1, 0.94],
    figure: {
      build: [1.12, 1.06, 1.1],
      body: 0.026,
      neck: 0.03,
      legs: 0.012,
      paws: 0.014,
      tail: 0.03,
      cheeks: 0.022,
    },
  },
  {
    id: "black",
    name: "Black cat",
    pattern: "plain",
    back: 0x08070a,
    side: 0x0e0c11,
    mark: 0x08070a,
    pale: 0x0e0c11,
    ear: 0x3a262c,
    eyes: GOLD,
    lid: 0x1c181d,
    nose: 0x2b2226,
    mouth: 0x070506,
    collar: 0xd4322c,
    shaggy: 0.95,
    ears: [1, 1],
    figure: {
      build: [0.97, 1.02, 1.03],
      body: -0.01,
      neck: -0.006,
      legs: -0.004,
      paws: -0.003,
      tail: -0.004,
      cheeks: -0.004,
    },
  },
  {
    id: "white",
    name: "White cat",
    pattern: "plain",
    back: 0xf4f0ea,
    side: 0xffffff,
    mark: 0xf4f0ea,
    pale: 0xffffff,
    ear: 0xf0a9a8,
    eyes: ["#eaf7a0", "#b6dc5a", "#5fa83e", "#23451a"],
    lid: 0xeee6dd,
    nose: 0xec9a9c,
    mouth: 0x9a6a62,
    collar: 0x7d56b5,
    shaggy: 1.15,
    ears: [1, 1],
    figure: {
      build: [1.06, 0.97, 0.98],
      body: 0.02,
      neck: 0.018,
      legs: 0.008,
      paws: 0.008,
      tail: 0.012,
      cheeks: 0.02,
    },
  },
  {
    id: "siamese",
    name: "Siamese",
    pattern: "points",
    back: 0xd9bd97,
    side: 0xf0e0c6,
    mark: 0x130906,
    pale: 0xf7ecd9,
    ear: 0x3d2620,
    eyes: BLUE,
    lid: 0x35221b,
    nose: 0x2a1815,
    mouth: 0x140a08,
    collar: 0xe0a021,
    shaggy: 0.62,
    ears: [1.1, 1.14],
    figure: {
      build: [0.9, 1.13, 1.08],
      body: -0.026,
      neck: -0.02,
      legs: -0.01,
      paws: -0.008,
      tail: -0.014,
      cheeks: -0.02,
    },
  },
];

const KEY = "cat-obstacle-course:cat";

/** The one played with last time. */
export function lastBreed(): Breed {
  let id: string | null = null;
  try {
    id = localStorage.getItem(KEY);
  } catch {
    // Private browsing: it only has to be picked again.
  }
  return BREEDS.find(b => b.id === id) ?? BREEDS[0];
}

export function keepBreed(breed: Breed): void {
  try {
    localStorage.setItem(KEY, breed.id);
  } catch {
    // As above.
  }
}
