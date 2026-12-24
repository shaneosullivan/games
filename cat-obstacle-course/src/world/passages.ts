import {CAT, HOUSE, PASSAGE} from "../config";
import {
  LANDING,
  type House,
  SCREEN,
  UPSTAIRS,
  type Hung,
  WARDROBE,
} from "./house";
import {CURLY_DOG, DRAWING, SPOTTY_DOG} from "./pictures";

/** Where a cat goes, and which way: `x` across and `d` along the house. */
interface Spot {
  x: number;
  y: number;
  d: number;
}

/** One end of a secret passage. Nothing about it shows. */
export interface Doorway {
  /** Which way is in, as steps of `x` and `d`. */
  into: {x: number; d: number};
  /** Where the cat's middle is when its nose is against it. */
  face: number;
  /** How far along it runs, and the heights a cat gets in at. */
  from: number;
  to: number;
  low: number;
  high: number;
  /** Behind it, out of sight; and the floor in front, for coming out on. */
  inside: Spot;
  land: Spot;
}

/** Behind a picture on a side wall. `land` is somewhere to stand by it. */
function behind(p: Hung, land: Spot): Doorway {
  const bottom = p.y - p.h / 2;
  return {
    into: {x: p.side, d: 0},
    face: p.side * (HOUSE.half - CAT.half),
    from: p.d - p.w / 2,
    to: p.d + p.w / 2,
    // It pulls itself up by its front paws, so they are all that must reach.
    low: bottom - CAT.height - PASSAGE.reach,
    high: p.y + p.h / 2,
    inside: {
      x: p.side * (HOUSE.half + PASSAGE.deep),
      y: bottom + 0.2,
      d: p.d,
    },
    land,
  };
}

/** Each passage, by its two ends. In at either is out at the other, always, so
 *  that turning round and going back in does what anyone would expect. */
export function passages(
  house: House,
): ReadonlyArray<readonly [Doorway, Doorway]> {
  const picture = (src: string, x: number, y: number, d: number): Doorway =>
    behind(house.hung.get(src)!, {x, y, d});
  const {x, d, w, depth} = WARDROBE;
  const front = d - depth / 2;
  const wardrobe: Doorway = {
    into: {x: 0, d: 1},
    face: front - CAT.half,
    from: x - w / 2,
    to: x + w / 2,
    low: 0,
    high: 3,
    inside: {x, y: 0, d: front + PASSAGE.deep},
    land: {x, y: 0, d: front - 1.7},
  };
  const telly: Doorway = {
    into: {x: 0, d: 1},
    face: SCREEN.d - CAT.half,
    from: SCREEN.x - SCREEN.w / 2,
    to: SCREEN.x + SCREEN.w / 2,
    // From up on its stand, not from the floor.
    low: UPSTAIRS + 1,
    high: UPSTAIRS + SCREEN.y + SCREEN.h / 2,
    inside: {
      x: SCREEN.x,
      y: UPSTAIRS + SCREEN.y - SCREEN.h / 2 + 0.2,
      d: SCREEN.d + PASSAGE.deep,
    },
    // Clear of the plugs.
    land: {x: -1.2, y: UPSTAIRS, d: 166.2},
  };
  return [
    // On the worktop, well short of the hob.
    [wardrobe, picture(DRAWING, -5.75, 2.6, 50.4)],
    // From one dog to another: the rim of the bath, and the back of the sofa.
    [
      picture(SPOTTY_DOG, 5.6, 1.1, 75.8),
      picture(CURLY_DOG, -5.4, UPSTAIRS + 1.7, 151),
    ],
    // The landing just beyond the sprinklers.
    [telly, picture(LANDING, 5.3, UPSTAIRS, 195)],
  ];
}

/** Is the cat here, and shoving, (`wx`, `wz`), at the way in? */
export function shoving(
  p: Doorway,
  at: {x: number; y: number; z: number},
  wx: number,
  wz: number,
): boolean {
  const across = p.into.x !== 0;
  const off = across ? at.x : -at.z;
  const along = across ? -at.z : at.x;
  const push = wx * p.into.x - wz * p.into.d;
  return (
    Math.abs(off - p.face) < 0.08 &&
    along > p.from &&
    along < p.to &&
    at.y >= p.low &&
    at.y < p.high &&
    push > 0.3 &&
    // Going along it with a shoulder to it does not count.
    push > Math.hypot(wx, wz) * 0.7
  );
}
