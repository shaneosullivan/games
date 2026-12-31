import {CLOCK} from "../config";

// Where the sun really is over Kinsale, at any time on any day: the sums the
// American weather service publishes for it, good to a minute or so.

/** A day, and minutes since midnight by the clocks in Ireland. */
export interface Moment {
  year: number;
  /** From 1. */
  month: number;
  day: number;
  minutes: number;
}

export interface Bearing {
  /** Degrees clockwise from north, and degrees up. */
  azimuth: number;
  elevation: number;
}

const RAD = Math.PI / 180;
const DAY = 86_400_000;

/** The last Sunday of a month with 31 days, at one in the morning in
 *  Greenwich, which is when the clocks change. */
const lastSunday = (year: number, month: number): number => {
  const end = Date.UTC(year, month - 1, 31, 1);
  return end - new Date(end).getUTCDay() * DAY;
};

/** Minutes the clocks are ahead of Greenwich then. */
function ahead({year, month, day, minutes}: Moment): number {
  // Nobody had thought of changing them before that.
  if (year < 1916) {
    return 0;
  }
  const at = Date.UTC(year, month - 1, day, 0, minutes);
  // An hour on in the spring, which they then are when it is time to go back.
  return at >= lastSunday(year, 3) && at < lastSunday(year, 10) + 3_600_000
    ? 60
    : 0;
}

export function sunAt(when: Moment): Bearing {
  const {year, month, day, minutes} = when;
  const utc = minutes - ahead(when);
  const days = Date.UTC(year, month - 1, day) / DAY + utc / 1440 - 10957.5;
  const t = days / 36525;
  const {sin, cos, tan} = Math;
  const long = (280.46646 + t * (36000.76983 + t * 0.0003032)) * RAD;
  const round = (357.52911 + t * (35999.05029 - 0.0001537 * t)) * RAD;
  const oval = 0.016708634 - t * 0.000042037;
  const middle =
    sin(round) * (1.914602 - t * 0.004817) +
    sin(2 * round) * 0.019993 +
    sin(3 * round) * 0.000289;
  const node = (125.04 - 1934.136 * t) * RAD;
  const seen = long + (middle - 0.00569 - 0.00478 * sin(node)) * RAD;
  const tilt = (23.4392911 - 0.0130042 * t + 0.00256 * cos(node)) * RAD;
  const north = Math.asin(sin(tilt) * sin(seen));
  // How far a sundial is from a clock, minutes.
  const y = tan(tilt / 2) ** 2;
  const dial =
    (4 / RAD) *
    (y * sin(2 * long) -
      2 * oval * sin(round) +
      4 * oval * y * sin(round) * cos(2 * long) -
      0.5 * y * y * sin(4 * long) -
      1.25 * oval * oval * sin(2 * round));
  const hour = ((utc + dial + 4 * CLOCK.longitude) / 4 - 180) * RAD;
  const here = CLOCK.latitude * RAD;
  const up = Math.asin(
    sin(here) * sin(north) + cos(here) * cos(north) * cos(hour),
  );
  const azimuth =
    Math.atan2(sin(hour), cos(hour) * sin(here) - tan(north) * cos(here)) /
      RAD +
    180;
  // The air bends its light, so that it is seen when it is just under the edge.
  const flat = up / RAD;
  const lifted =
    flat > -2 ? 1.02 / tan((flat + 10.3 / (flat + 5.11)) * RAD) / 60 : 0;
  return {azimuth, elevation: flat + Math.max(0, Math.min(0.6, lifted))};
}

/** The first minute it is over the horizon that day, the last, and when it is
 *  highest. At this latitude there is always one of each. */
export function sunTimes(when: Moment): {
  rise: number;
  noon: number;
  set: number;
} {
  let [rise, set, noon, most] = [0, 1439, 720, -90];
  let was = false;
  for (let minutes = 0; minutes < 1440; minutes++) {
    const {elevation} = sunAt({...when, minutes});
    // The top of it, and not its middle.
    const is = elevation > -0.27;
    if (is && !was) {
      rise = minutes;
    } else if (was && !is) {
      set = minutes;
    }
    if (elevation > most) {
      most = elevation;
      noon = minutes;
    }
    was = is;
  }
  return {rise, noon, set};
}
