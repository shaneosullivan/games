import type {StationId} from "./config";
import type {Running} from "./core/sounds";

export interface Tool {
  id: ToolId;
  name: string;
  /** The noise it makes for as long as it is held on. */
  sound?: Running;
  /** It throws something from a little way off, so it cannot reach round to
   *  the far side; the others are pressed right in. */
  thrown?: boolean;
  /** Where on its picture the working end is, out of a hundred. */
  tip: readonly [number, number];
}

export type ToolId =
  | "hand"
  | "brush"
  | "scissors"
  | "shaver"
  | "dryer"
  | "grow"
  | "shampoo"
  | "bubbles"
  | "scrub"
  | "bucket"
  | "shower"
  | "dye";

export const TOOLS: Record<ToolId, Tool> = {
  hand: {id: "hand", name: "Pat", tip: [40, 20]},
  brush: {id: "brush", name: "Hairbrush", tip: [26, 52]},
  scissors: {id: "scissors", name: "Scissors", tip: [12, 22]},
  shaver: {id: "shaver", name: "Shaver", sound: "buzz", tip: [16, 14]},
  dryer: {
    id: "dryer",
    name: "Hairdryer",
    sound: "dryer",
    thrown: true,
    tip: [-3, 36],
  },
  grow: {
    id: "grow",
    name: "Grow spray",
    sound: "spray",
    thrown: true,
    tip: [16, 21],
  },
  shampoo: {id: "shampoo", name: "Shampoo", thrown: true, tip: [17, 20]},
  bubbles: {id: "bubbles", name: "Bubble bath", sound: "pour", tip: [14, 34]},
  scrub: {id: "scrub", name: "Scrubber", tip: [50, 78]},
  bucket: {id: "bucket", name: "Bucket of water", tip: [50, 50]},
  shower: {
    id: "shower",
    name: "Shower",
    sound: "water",
    thrown: true,
    tip: [32, 76],
  },
  dye: {
    id: "dye",
    name: "Dye",
    sound: "spray",
    thrown: true,
    tip: [20, 4],
  },
};

/** What is on each station's panel, biggest things first. */
export const TRAY: Record<StationId, ReadonlyArray<ToolId>> = {
  bath: ["shampoo", "scrub", "bubbles", "bucket", "shower", "hand"],
  dry: ["dryer", "brush", "hand"],
  cut: ["shaver", "scissors", "grow", "hand"],
  dress: ["hand"],
};
