import {TRIP} from "../config";

// Indoors without the town.
//
// A tablet has no room for the town and for anything else as well, and closes
// the page without a word if it is asked for both. The town cannot be put by and
// got out again either: nothing of it is kept once it is on the graphics card.
// So to go in somewhere, this same page is opened again with `?inside=` on its
// address, which has just the room in it (indoors.ts), and to come out the page
// is opened as ever, by a link to the door. A page that goes takes all it had
// with it, which is more than could be picked out and let go by hand.

export const ROOMS = ["pub", "salon", "bakery"] as const;
export type RoomName = (typeof ROOMS)[number];

const ASK = "inside";

/** Which room this page is to be, if it is not to be the town. It is taken off
 *  the address at once: if the page is closed for any reason and opened again by
 *  itself, that is then back to the town, and not to whatever went wrong. */
export function roomAsked(): RoomName | null {
  const url = new URL(location.href);
  const room = ROOMS.find(name => name === url.searchParams.get(ASK));
  if (!room) {
    return null;
  }
  url.searchParams.delete(ASK);
  // Not `history.replaceState()`: see core/address.ts.
  History.prototype.replaceState.call(history, history.state, "", url);
  return room;
}

/** Off in, to come out again at `spot`, as core/placeLink.ts writes one. Let go
 *  of the graphics card first. */
export function goIndoors(room: RoomName, spot: string): void {
  // Some browsers keep a page that was left, to show it again at once. There
  // would be nothing on this one.
  window.addEventListener("pageshow", e => {
    if (e.persisted) {
      location.reload();
    }
  });
  const url = new URL(location.href);
  url.searchParams.set(ASK, room);
  url.hash = spot;
  // In place of this page, and not after it, so that it is not kept to go back
  // to.
  location.replace(url);
}

/** And out again: the address has been the door's all along. */
export function goOutdoors(): void {
  location.reload();
}

/** Whether a page is there to be had. The town is still up when this is asked,
 *  and once it is gone there would only be the browser's own page to say that
 *  there is no internet. */
export async function canReach(page: string): Promise<boolean> {
  try {
    const got = await fetch(page, {
      signal: AbortSignal.timeout(TRIP.patience * 1000),
    });
    // All of it, so that it is at hand.
    await got.arrayBuffer();
    return got.ok;
  } catch {
    return false;
  }
}
