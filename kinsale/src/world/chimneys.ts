// Where every chimney is, for whoever is stood on one.
//
// What a roof is to stand on is only known every BUMP.roofCell, so there a
// chimney is a rounded hump, and not told from any other steep bit of roof:
// they slid off it. So whatever draws one says where it is.

import {CLIMB} from "../config";

interface Stack {
  x: number;
  z: number;
  /** From the middle of it to a corner, metres. */
  reach: number;
  /** The top of the roof it comes up through. */
  roof: number;
}

const SQUARE = 8;

class Chimneys {
  private readonly squares = new Map<string, Array<Stack>>();

  add(x: number, z: number, long: number, wide: number, roof: number): void {
    const key = `${Math.floor(x / SQUARE)},${Math.floor(z / SQUARE)}`;
    const here = this.squares.get(key) ?? [];
    here.push({x, z, reach: Math.hypot(long, wide) / 2, roof});
    this.squares.set(key, here);
  }

  /** Whether feet there are up on one, and not on the roof beside it. */
  under(x: number, y: number, z: number): boolean {
    const {round, over} = CLIMB.slip.chimney;
    const i = Math.floor(x / SQUARE);
    const j = Math.floor(z / SQUARE);
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        for (const s of this.squares.get(`${i + di},${j + dj}`) ?? []) {
          if (
            y > s.roof + over &&
            Math.hypot(x - s.x, z - s.z) < s.reach + round
          ) {
            return true;
          }
        }
      }
    }
    return false;
  }
}

export const chimneys = new Chimneys();
