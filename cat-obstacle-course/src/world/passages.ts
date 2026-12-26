import {CAT, HOUSE, PASSAGE} from "../config";
import {
  CAT_CORNER,
  CLOCK,
  LAUNDRY,
  LAVA_ROOM,
  GYM,
  EAVES,
  GLOBE,
  LOG_ROOM,
  LOFT,
  MAZE_ROOM,
  NURSERY,
  POT,
  WEIGHTS,
  MORE_STAIRS,
  WASHERS,
  House,
  SCREEN,
  UPSTAIRS,
  type Hung,
  WARDROBE,
  RAILS,
  CUPBOARD,
  TOP,
} from "./house";
import {CURLY_DOG, DRAWING, PEACE, SPOTTY_DOG} from "./pictures";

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
  /** Where to come out in its place, when there is a train in it. */
  otherwise?: Doorway;
}

/** Behind a picture on a side wall, or out of a window. `land` is somewhere to stand by it. */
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

/** Every way in, and the way out that it leads to. They make a chain: for
 *  most of the house, turning round and going back in where you came out is not
 *  the way back, but the way on. */
export function passages(
  house: House,
): ReadonlyArray<readonly [Doorway, Doorway]> {
  const picture = (src: string, x: number, y: number, d: number): Doorway =>
    behind(house.hung.get(src)!, {x, y, d});
  // The nearest window on the same wall as wherever the cat is to land.
  const pane = (x: number, y: number, d: number): Doorway => {
    const near = house.panes
      .filter(p => p.side === Math.sign(x))
      .sort((a, b) => Math.abs(a.d - d) - Math.abs(b.d - d));
    return behind(near[0], {x, y, d});
  };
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
  const doors = CUPBOARD.d - CUPBOARD.depth / 2;
  const cupboard: Doorway = {
    into: {x: 0, d: 1},
    face: doors - CAT.half,
    from: CUPBOARD.x - CUPBOARD.w / 2,
    to: CUPBOARD.x + CUPBOARD.w / 2,
    low: UPSTAIRS,
    // By its doors. A cat on its way up onto it is left to get there.
    high: UPSTAIRS + 0.5,
    inside: {x: CUPBOARD.x, y: UPSTAIRS + 0.2, d: doors + PASSAGE.deep},
    land: {x: CUPBOARD.x, y: UPSTAIRS, d: doors - 1.3},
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
  // Off the rails to land, for there may be a train along at any moment; and
  // near enough to them to go back in without being in its way.
  const hole = (side: number, otherwise?: Doorway): Doorway => ({
    into: {x: side, d: 0},
    face: side * (HOUSE.half - CAT.half),
    from: RAILS.d - 0.9,
    to: RAILS.d + 0.9,
    low: 0,
    high: RAILS.hole,
    inside: {x: side * (HOUSE.half + PASSAGE.deep), y: 0.1, d: RAILS.d},
    land: {x: side * 5.7, y: 0, d: RAILS.d + 1.4},
    otherwise,
  });
  const left = hole(-1);
  const right = hole(1, left);

  // The rest are all on the top floor, and have to be jumped at: brushing past
  // the side of a tall clock is not asking to go through it.
  const jumped = {low: TOP + 0.35, high: TOP + 3};
  const dial = CLOCK.d - CLOCK.depth / 2;
  const clock: Doorway = {
    ...jumped,
    into: {x: 0, d: 1},
    face: dial - CAT.half,
    from: CLOCK.x - CLOCK.w / 2,
    to: CLOCK.x + CLOCK.w / 2 + 0.1,
    inside: {x: CLOCK.x, y: TOP + 0.8, d: dial + PASSAGE.deep},
    land: {x: CLOCK.x + 0.4, y: TOP, d: dial - 1.3},
  };
  // In at the front of either of the bottom machines, or the side of the pair
  // of them. Walked at or jumped at: whoever has been told there is a way in
  // here will try both, and neither may be the wrong one.
  const each = (WASHERS.d1 - WASHERS.d0) / 2;
  const glass = WASHERS.x - WASHERS.w / 2;
  const bottom = {low: TOP, high: TOP + WASHERS.high};
  const washers = [0.5, 1.5].map((nth): Doorway => {
    const mid = WASHERS.d0 + nth * each;
    return {
      ...bottom,
      into: {x: 1, d: 0},
      face: glass - CAT.half,
      from: mid - each / 2 - CAT.half,
      to: mid + each / 2 + CAT.half,
      inside: {x: glass + PASSAGE.deep, y: TOP + 0.25, d: mid},
      land: {x: glass - 1.2, y: TOP, d: mid},
    };
  });
  const beside = ([1, -1] as const).map((way, i): Doorway => {
    const {inside, land} = washers[i];
    return {
      ...bottom,
      into: {x: 0, d: way},
      face: (way > 0 ? WASHERS.d0 : WASHERS.d1) - way * CAT.half,
      from: glass - CAT.half,
      to: HOUSE.half,
      inside,
      land,
    };
  });
  // Out of the wall on the dry side of the lava, to the right of the door.
  const step = LAVA_ROOM.d0 + 1.5;
  const hatch: Doorway = {
    ...jumped,
    into: {x: 1, d: 0},
    face: HOUSE.half - CAT.half,
    from: step - 0.8,
    to: step + 0.8,
    inside: {x: HOUSE.half + PASSAGE.deep, y: TOP + 0.8, d: step},
    land: {x: 5.7, y: TOP, d: step},
  };
  const corner = {
    ...jumped,
    inside: {x: -HOUSE.half - 0.7, y: TOP + 0.8, d: LAVA_ROOM.d0 - 0.4},
    land: {x: -5.4, y: TOP, d: step},
  };
  const corners: ReadonlyArray<Doorway> = [
    {
      ...corner,
      into: {x: -1, d: 0},
      face: -HOUSE.half + CAT.half,
      from: LAVA_ROOM.d0,
      to: LAVA_ROOM.d0 + 1.7,
    },
    {
      ...corner,
      into: {x: 0, d: -1},
      face: LAVA_ROOM.d0 + HOUSE.wallThick / 2 + CAT.half,
      from: -HOUSE.half,
      to: -HOUSE.half + 1.7,
    },
  ];

  // On the worktop, well short of the hob.
  const drawing = picture(DRAWING, -5.75, 2.6, 50.4);
  // On a cardboard box, this side of the gate, where the puppy cannot reach.
  const peace = picture(PEACE, 5.9, UPSTAIRS + 1.02, 123.8);
  // On the back of the sofa.
  const curly = picture(CURLY_DOG, -5.4, UPSTAIRS + 1.7, 151);
  const lower = pane(-5.6, UPSTAIRS, MORE_STAIRS.d0 + 2);
  const stair = MORE_STAIRS.d0 + 12;
  const upper = pane(5.4, House.stepTop(stair), stair);
  const laundry = pane(5.7, TOP, LAUNDRY.d0 + 8.5);
  const last = pane(-5.6, EAVES, CAT_CORNER.d0 + 5);

  // A corner beside the door in to a room, from either wall of it. Walking into
  // it does: it is out of everybody's way.
  const nook = (
    side: 1 | -1,
    d0: number,
    floor: number,
    high: number,
  ): ReadonlyArray<Doorway> => {
    const edge = side * HOUSE.half;
    const both = {
      low: floor,
      high: floor + high,
      inside: {x: edge + side * 0.7, y: floor + 0.2, d: d0 - 0.4},
      land: {x: side * 5.4, y: floor, d: d0 + 1.2},
    };
    return [
      {
        ...both,
        into: {x: side, d: 0},
        face: edge - side * CAT.half,
        from: d0,
        to: d0 + 1.5,
      },
      {
        ...both,
        into: {x: 0, d: -1},
        face: d0 + HOUSE.wallThick / 2 + CAT.half,
        from: Math.min(edge, edge - side * 1.5),
        to: Math.max(edge, edge - side * 1.5),
      },
    ];
  };
  // The maze's, where there is no jumping; and the log room's, which is short
  // of where the logs roll to.
  const nooks = nook(-1, MAZE_ROOM.d0, TOP, 0.5);
  const logs = nook(1, LOG_ROOM.d0, EAVES, 3);
  // Behind the weights on the right, from in front or from the far end; and
  // into the big teapot, from anywhere round it.
  const shut = {low: LOFT, high: LOFT + WEIGHTS.top};
  const rack = {
    ...shut,
    inside: {x: WEIGHTS.x + 0.2, y: LOFT + 0.2, d: WEIGHTS.d},
    land: {x: 4.5, y: LOFT, d: WEIGHTS.d},
  };
  const racks: Array<Doorway> = [
    {
      ...rack,
      into: {x: 1, d: 0},
      face: WEIGHTS.x - WEIGHTS.w / 2 - CAT.half,
      from: WEIGHTS.d - WEIGHTS.long / 2 - CAT.half,
      to: WEIGHTS.d + WEIGHTS.long / 2 + CAT.half,
    },
    {
      ...rack,
      into: {x: 0, d: -1},
      face: WEIGHTS.d + WEIGHTS.long / 2 + CAT.half,
      from: WEIGHTS.x - WEIGHTS.w / 2 - CAT.half,
      to: HOUSE.half,
    },
  ];
  // And for a cat that jumped, and is up on top of them: the walls behind.
  const over = {low: shut.high - 0.1, high: shut.high + 2};
  racks.push(
    {...racks[0], ...over, face: HOUSE.half - CAT.half},
    {
      ...racks[1],
      ...over,
      face: GYM.d0 + HOUSE.wallThick / 2 + CAT.half,
    },
  );
  // Something round, against the right-hand wall: from this side, or the front
  // or the back of it.
  const about = (
    {x, d, w}: {x: number; d: number; w: number},
    ways: Pick<Doorway, "low" | "high" | "inside" | "land">,
  ): ReadonlyArray<Doorway> => {
    const round = w / 2 + CAT.half;
    return [
      {
        ...ways,
        into: {x: 1, d: 0},
        face: x - round,
        from: d - round,
        to: d + round,
      },
      ...([1, -1] as const).map(way => ({
        ...ways,
        into: {x: 0, d: way},
        face: d - way * round,
        from: x - round,
        to: HOUSE.half,
      })),
    ];
  };
  const pots = about(POT, {
    low: LOFT,
    high: LOFT + POT.top,
    inside: {x: POT.x, y: LOFT + 0.3, d: POT.d},
    land: {x: POT.x - 1.8, y: LOFT, d: POT.d},
  });
  const globe = about(GLOBE, {
    low: EAVES,
    high: EAVES + GLOBE.top,
    inside: {x: GLOBE.x, y: EAVES + 0.5, d: GLOBE.d},
    land: {x: GLOBE.x - 2.2, y: EAVES, d: GLOBE.d},
  });
  // Between the first two spills, on the dry bit.
  const window = pane(3, LOFT, NURSERY.d0 + 4.6);

  return [
    [wardrobe, drawing],
    [drawing, right],
    // Not one of the chain, but it goes to the same place.
    [picture(SPOTTY_DOG, 5.6, 1.1, 75.8), right],
    [left, peace],
    [right, peace],
    [peace, curly],
    [curly, peace],
    [telly, cupboard],
    [cupboard, lower],
    [lower, cupboard],
    // Past whoever is asleep.
    [upper, laundry],
    [laundry, upper],
    [clock, laundry],
    ...[...washers, ...beside].map(side => [side, hatch] as const),
    [hatch, washers[0]],
    ...corners.map(side => [side, last] as const),
    [last, corners[0]],
    ...nooks.map(side => [side, racks[0]] as const),
    ...racks.map(side => [side, pots[0]] as const),
    ...pots.map(side => [side, window] as const),
    [window, pots[0]],
    ...globe.map(side => [side, logs[0]] as const),
    ...logs.map(side => [side, globe[0]] as const),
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
