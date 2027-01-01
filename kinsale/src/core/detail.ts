import {LEVELS} from "./device";

// How much detail somebody has asked for by hand, in the developer's part of
// the settings, and not left to core/device.ts. It is for trying things out,
// so if it turns out to be more than the device can hold it is forgotten: or
// the page would fall over each time it was opened, with no way to the switch.

const KEY = "kinsale.detail";

export function pickedDetail(): number | null {
  try {
    const at = (LEVELS as ReadonlyArray<string | null>).indexOf(
      localStorage.getItem(KEY),
    );
    return at < 0 ? null : at;
  } catch {
    return null;
  }
}

/** Null is to leave it to the game. */
export function keepDetail(level: number | null): void {
  try {
    if (level === null) {
      localStorage.removeItem(KEY);
    } else {
      localStorage.setItem(KEY, LEVELS[level]);
    }
  } catch {
    // Not allowed to keep anything, and so there is no changing it.
  }
}
