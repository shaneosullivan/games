import type {Language} from "../../../shared/words";

// Whoever has this game inside of theirs, if anybody has.
//
// Kinsale opens it in a frame for the grooming salon there, as
// index.html?in=kinsale&language=en, and with &quiet if the sound is off. By itself the game
// has neither, and none of this does anything. What is said to Kinsale is read
// in kinsale/src/salon/visit.ts.

const asked = new URLSearchParams(location.search);

/** In Kinsale, so there is a way back out to it. Somebody sent that address by
 *  itself is not in there, and has nowhere to go back to. */
export const inKinsale =
  asked.get("in") === "kinsale" && window.parent !== window;

/** The sound was off out there, so it starts off in here. */
export const startsQuiet = inKinsale && asked.has("quiet");

/** What the town is written in, and so this as well; or null if it is by itself
 *  and goes by what was chosen. */
export const hostLanguage: Language | null = inKinsale
  ? asked.get("language") === "ko"
    ? "ko"
    : "en"
  : null;

/** What to put on the address of a page of this game opened inside it, for that
 *  to know the same. */
export const passedOn = hostLanguage
  ? `&in=kinsale&language=${hostLanguage}`
  : "";

/** `ready` once there is something to see, and `leave` to go back. */
export function tellHost(what: "ready" | "leave"): void {
  if (inKinsale) {
    window.parent.postMessage({pets: what}, location.origin);
  }
}
