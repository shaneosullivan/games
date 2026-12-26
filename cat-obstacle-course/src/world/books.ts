import {t} from "../core/words";
import * as THREE from "three";
import {PALETTE as C} from "../render/materials";
import type {Kit} from "./kit";

/**
 * What a cat keeps on its shelves, top shelf first. A line each, broken where
 * they are to be broken: a spine is narrow, and no word is worth splitting.
 */
const SHELVES: ReadonlyArray<ReadonlyArray<string>> = [
  [
    "Harry|Pawter",
    "The|Great|Catsby",
    "Lord|of the|Strings",
    "A Tale|of Two|Kitties",
    "Meow-|tilda",
  ],
  [
    "The Very|Hungry|Kitty",
    "Where|the Wild|Naps Are",
    "Winnie|the|Mew",
    "Good-|night|Meow",
    "The|Secret|Sardine",
  ],
  [
    "Moby|Lick",
    "20,000|Naps|Under|the Sofa",
    "War|and|Fleas",
    "Romeow|&|Juliet",
    "Little|Whiskers",
  ],
  [
    "The Lion,|the Witch|& the Card-|board Box",
    "Purride|&|Prejudice",
    "The Wind|in the|Whiskers",
    "Of Mice|and|Mmm",
    "Diary of|a Wimpy|Kitten",
  ],
];

/** And in the library, where there are two cases of them. */
export const MORE_SHELVES: ReadonlyArray<ReadonlyArray<ReadonlyArray<string>>> =
  [
    [
      [
        "Charlie|& the|Catnip|Factory",
        "Paw-|dington",
        "The|Gruffa-|purr",
        "Black|Mewty",
        "Peter|Paw",
      ],
      [
        "James|& the|Giant|Perch",
        "Alice in|Wonder-|nap",
        "Sherlock|Hisses",
        "The|Hob-|kit",
        "Oliver|Twitch",
      ],
      [
        "Around|the House|in 80|Naps",
        "Treasure|Tin",
        "The|Jungle|Kit",
        "The BFG:|Big Furry|Ginger",
        "Heidi|& Go|Seek",
      ],
      [
        "Green|Eggs|& Tuna",
        "Franken-|feline",
        "The Three|Mewska-|teers",
        "Robinson|Mewsoe",
        "Stuart|Little?|Yum!",
      ],
    ],
    [
      [
        "The Tale|of Peter|Tabby",
        "Dr|Do-|Litter",
        "Mary|Pawpins",
        "The|Railway|Kittens",
        "Pippi|Long-|whisker",
      ],
      [
        "Five Go|to the|Fridge",
        "The|Borrowed|Slipper",
        "Swallows|& Ama-|yawns",
        "The Little|Prince-|ss Puss",
        "Purrcy|Jackson",
      ],
      [
        "Journey|to the|Top of the|Curtains",
        "Don|Cat-|xote",
        "The Call|of the|Dinner",
        "Great|Eggs-|pectations",
        "White|Fangs",
      ],
      [
        "How the|Kitten|Stole the|Tinsel",
        "The|Iron|Mew",
        "Goose-|bumps|& Fluff",
        "The Cat|in the|Box",
        "The End|of my|Tail",
      ],
    ],
  ];

/** Five fat books to a shelf and not nine thin ones: they have to be read from
 *  across the room, the right way up, by somebody new to reading. */
const BOOK = {
  width: 0.72,
  pitch: 0.765,
  depth: 0.2,
  /** Heights, taken in turn, so that the tops are uneven. */
  tall: [1.04, 0.96, 1.08, 1, 0.92],
  /** How far in front of the spine the lettering sits. */
  proud: 0.012,
} as const;

const SHELF = {bottom: 0.32, pitch: 1.4} as const;

/** Pixels across one spine, and the most a letter may fill of its height. */
const SPINE = 256;
const BIGGEST = 0.27;

/** The cloth, and what shows up on it. */
const COVERS: ReadonlyArray<[number, string]> = [
  [C.red, "#fff3d6"],
  [C.blue, "#fff3d6"],
  [C.yellow, "#43210f"],
  [C.greenDark, "#fff3d6"],
  [C.purple, "#fff3d6"],
  [C.orange, "#331707"],
];

/**
 * Stands the books on their shelves, and hands back all of their lettering as
 * one mesh. The books themselves go in with the rest of the furniture; the
 * lettering is the one thing in the room that needs a picture.
 */
export function books(
  kit: Kit,
  x: number,
  d: number,
  material: THREE.MeshStandardMaterial,
  shelves = SHELVES,
): THREE.Mesh {
  const across = shelves[0].length;
  const canvas = document.createElement("canvas");
  const cellH = Math.round((SPINE * Math.max(...BOOK.tall)) / BOOK.width);
  canvas.width = SPINE * across;
  canvas.height = cellH * shelves.length;
  const g = canvas.getContext("2d");
  if (!g) {
    throw new Error("no 2d context for the books");
  }

  const at: Array<number> = [];
  const uv: Array<number> = [];
  const normal: Array<number> = [];
  shelves.forEach((titles, row) => {
    const y = SHELF.bottom + (shelves.length - 1 - row) * SHELF.pitch;
    titles.forEach((title, i) => {
      const tall = BOOK.tall[(i + row * 2) % BOOK.tall.length];
      const bx = x + (i - (across - 1) / 2) * BOOK.pitch;
      const [cover, letters] = COVERS[(i + row * 2) % COVERS.length];
      kit.box(bx, d, y, BOOK.width, BOOK.depth, tall, cover, 0.03);

      const h = Math.round((SPINE * tall) / BOOK.width);
      const px = i * SPINE;
      const py = row * cellH;
      letter(g, t(title).split("|"), letters, px, py, h);

      const [x0, x1] = [bx - BOOK.width / 2, bx + BOOK.width / 2];
      const z = -d + BOOK.depth / 2 + BOOK.proud;
      const y0 = kit.lift + y;
      const [u0, u1] = [px / canvas.width, (px + SPINE) / canvas.width];
      const [v0, v1] = [1 - (py + h) / canvas.height, 1 - py / canvas.height];
      at.push(x0, y0, z, x1, y0, z, x1, y0 + tall, z);
      at.push(x0, y0, z, x1, y0 + tall, z, x0, y0 + tall, z);
      uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
      for (let n = 0; n < 6; n++) {
        normal.push(0, 0, 1);
      }
    });
  });

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  // The bookcase is often seen from off to one side.
  map.anisotropy = 8;
  material.map = map;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  // After the books, however far off the middle of the furniture they are in
  // may be: they would be painted over it.
  mesh.renderOrder = 1;
  return mesh;
}

/** One title, each line as big as it will go, between two bands. */
function letter(
  g: CanvasRenderingContext2D,
  lines: Array<string>,
  colour: string,
  x: number,
  y: number,
  h: number,
): void {
  const font = (size: number) =>
    `800 ${size}px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif`;
  g.fillStyle = colour;
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (const band of [0.05, 0.93]) {
    g.fillRect(x, y + h * band, SPINE, h * 0.02);
  }

  const room = h * 0.8;
  let sizes = lines.map(line => {
    g.font = font(100);
    const fits = (SPINE * 0.88 * 100) / g.measureText(line).width;
    return Math.min(fits, h * BIGGEST);
  });
  const total = sizes.reduce((sum, size) => sum + size, 0);
  const squeeze = Math.min(1, room / total);
  sizes = sizes.map(size => size * squeeze);
  let top = y + h / 2 - (total * squeeze) / 2;
  lines.forEach((line, i) => {
    g.font = font(sizes[i]);
    g.fillText(line, x + SPINE / 2, top + sizes[i] / 2);
    top += sizes[i];
  });
}
