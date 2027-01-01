import {EASE} from "../config";

/** The dearer things in the picture, that can be done without. */
export interface Eased {
  /** How many times as long to leave between one reflection and the next. */
  reflect: number;
  /** How far off things are drawn from fewer pieces, as a share of usual. */
  detail: number;
  /** Share of the grass that is drawn. */
  grass: number;
  /** Whether corners are shaded. */
  corners: boolean;
  /** Share of the usual size, each way, for the clouds, and for all of it. */
  clouds: number;
  size: number;
}

/**
 * What is given up, a step at a time, on a device that is still slow once
 * render/sharpness.ts has done what it can. Which device that will be cannot
 * be told beforehand: two phones with the same chip are not as quick as each
 * other, nor is one of them when it is hot.
 *
 * It only goes down. Grass that came and went would be worse than none.
 */
export class Ease {
  private at = 0;

  constructor(
    private readonly set: (eased: Eased) => void,
    /** Called once there is no more to give up, and it is slow even so. */
    private readonly spent: () => void,
  ) {}

  /** How many steps have been given up. */
  get step(): number {
    return Math.min(this.at, EASE.length);
  }

  /** It is still slow: gives something up, if there is anything left to. */
  more(): boolean {
    if (this.at === EASE.length) {
      this.at++;
      this.spent();
    }
    if (this.at > EASE.length) {
      return false;
    }
    this.set(EASE[this.at++]);
    return true;
  }
}
