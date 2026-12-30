import {SHY} from "../config";

// Getting out from in front of a car. Whoever gets into one, the dogs and the
// cat are off to somewhere that it is not about to go; and after that they run
// again whenever it is coming at them.

/** A car with somebody in it. */
export interface Coming {
  readonly at: {readonly x: number; readonly z: number};
  readonly yaw: number;
  readonly velocity: {readonly x: number; readonly z: number};
  readonly spec: {readonly bumpers: {long: number; wide: number}};
}

type Place = readonly [number, number];

/** How far in front of it that is, whichever end is going first; how far to the
 *  left; and how fast it is going. */
function from(
  {at, yaw, velocity}: Coming,
  x: number,
  z: number,
): {ahead: number; left: number; speed: number} {
  const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)];
  const speed = velocity.x * fx + velocity.z * fz;
  const way = speed < -SHY.back ? -1 : 1;
  const [dx, dz] = [x - at.x, z - at.z];
  return {
    ahead: (dx * fx + dz * fz) * way,
    left: (dx * fz - dz * fx) * way,
    speed: Math.abs(speed),
  };
}

/** Whether somebody there is where it is about to be, or right beside it. */
export function inWay(car: Coming, x: number, z: number, spare = 0): boolean {
  const {ahead, left, speed} = from(car, x, z);
  const {long, wide} = car.spec.bumpers;
  return (
    ahead > -long - SHY.beside - spare &&
    ahead < long + SHY.ahead + speed * SHY.seconds + spare &&
    Math.abs(left) < wide + SHY.beside + spare
  );
}

/** Where to run to: the nearest of these that is well out of its way, and
 *  sooner on the same side of it than across in front of it. */
export function refuge(
  car: Coming,
  x: number,
  z: number,
  places: ReadonlyArray<Place>,
): Place | null {
  const side = Math.sign(from(car, x, z).left);
  let best: Place | null = null;
  let least = Infinity;
  for (const place of places) {
    const there = from(car, ...place);
    const off = Math.hypot(place[0] - car.at.x, place[1] - car.at.z);
    if (off < SHY.clear || inWay(car, ...place, SHY.spare)) {
      continue;
    }
    const far =
      Math.hypot(place[0] - x, place[1] - z) +
      (Math.sign(there.left) === side ? 0 : SHY.across);
    if (far < least) {
      least = far;
      best = place;
    }
  }
  return best;
}
