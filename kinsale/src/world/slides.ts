// What is there to be slid down, whether or not there is gravity: the stone
// sails on the Pier Road.

interface Spot {
  x: number;
  z: number;
}

class Slides {
  private readonly all: Array<{ring: ReadonlyArray<Spot>; top: Top}> = [];

  /** The outline of one, and how high it is at a spot. */
  add(ring: ReadonlyArray<Spot>, top: Top): void {
    this.all.push({ring, top});
  }

  /** Whether somebody with their feet there is on one. */
  under(x: number, feet: number, z: number): boolean {
    return this.all.some(({ring, top}) => {
      let inside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [a, b] = [ring[i], ring[j]];
        if (
          a.z > z !== b.z > z &&
          x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x
        ) {
          inside = !inside;
        }
      }
      return inside && Math.abs(top(x, z) - feet) < 0.4;
    });
  }
}

type Top = (x: number, z: number) => number;

export const slides = new Slides();

/** And what is soft, to be sunk into: the grain in the hopper. */
export const soft = new Slides();
