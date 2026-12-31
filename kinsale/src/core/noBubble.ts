/** Two taps closer together than this, in milliseconds, are one after the
 *  other to an iPad. */
const QUICK = 400;
/** And no further apart than this, in pixels. A finger that has gone further
 *  was pushing a list along, and may do it again at once. */
const NEAR = 24;

/**
 * Stops the see-through bubble an iPad or an iPhone puts round a finger that
 * taps one spot over and over: the glass it holds up for choosing a word.
 *
 * It comes up over a button too, whatever the page says about nothing being
 * for selecting, and goes only if the touch is turned down as it lands. That
 * leaves pointer events as they were but takes the click away as well, so a
 * button that waits for one is clicked from here.
 */
export function noBubble(): void {
  let last = -Infinity;
  let [downX, downY] = [0, 0];
  let waiting: {id: number; button: HTMLElement} | null = null;

  document.addEventListener(
    "touchstart",
    e => {
      const {clientX, clientY} = e.changedTouches[0];
      const quick =
        e.timeStamp - last < QUICK &&
        Math.hypot(clientX - downX, clientY - downY) < NEAR;
      [downX, downY] = [clientX, clientY];
      waiting = null;
      if (!e.cancelable || !(e.target instanceof Element)) {
        return;
      }
      // In a box for typing in, that glass is what it is for.
      if (e.target.closest('textarea, select, input:not([type="range"])')) {
        return;
      }
      const button = e.target.closest<HTMLElement>("button, a");
      // A list that scrolls has to be let, so there it is only the second of
      // two quick ones; as it is for anything that has not said it is still.
      const still = getComputedStyle(button ?? e.target).touchAction === "none";
      if (!still && !quick) {
        return;
      }
      e.preventDefault();
      // With another finger down there would have been no click to take away:
      // see shared/tapAnyway.ts.
      if (button && e.touches.length === 1) {
        waiting = {id: e.changedTouches[0].identifier, button};
      }
    },
    {passive: false},
  );
  document.addEventListener("touchend", e => {
    const {clientX, clientY} = e.changedTouches[0];
    const moved = Math.hypot(clientX - downX, clientY - downY) >= NEAR;
    last = moved ? -Infinity : e.timeStamp;
    const lifted = waiting;
    waiting = null;
    if (!lifted) {
      return;
    }
    for (const touch of e.changedTouches) {
      const {left, right, top, bottom} = lifted.button.getBoundingClientRect();
      const {clientX: x, clientY: y} = touch;
      if (
        touch.identifier === lifted.id &&
        x >= left &&
        x <= right &&
        y >= top &&
        y <= bottom
      ) {
        lifted.button.click();
      }
    }
  });
  document.addEventListener("touchcancel", () => {
    last = -Infinity;
    waiting = null;
  });
}
