// Remembering whether there is gravity, or whoever is playing can fly.

const KEY = "kinsale.gravity";

export function keptGravity(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    // Kept from the page by the browser: it is asked again each time.
    return false;
  }
}

export function keepGravity(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    // As above.
  }
}
