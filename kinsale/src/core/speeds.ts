/** The speeds there are to pick from on a horse or in the go-kart. */
export const SPEEDS = ["slow", "medium", "fast"] as const;
export type Speed = (typeof SPEEDS)[number];

/** What was last picked for each. */
export interface Speeds {
  horse: Speed;
  kart: Speed;
}

const KEY = "kinsale.speeds";

export function keptSpeeds(): Speeds {
  let was: Partial<Speeds> = {};
  try {
    was = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Speeds>;
  } catch {
    // Kept from the page by the browser: it is asked again each time.
  }
  const known = (speed?: Speed): Speed =>
    speed && SPEEDS.includes(speed) ? speed : "fast";
  return {horse: known(was?.horse), kart: known(was?.kart)};
}

export function keepSpeeds(speeds: Speeds): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(speeds));
  } catch {
    // Then it is only for this visit.
  }
}
