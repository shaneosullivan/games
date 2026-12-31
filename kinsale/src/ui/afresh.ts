import {AFRESH} from "../config";

// An iPad was seen with every button gone at once while the town went on being
// drawn: the name of the map as well, which nothing in here ever puts away. So
// it looks to be the browser that has lost what lies over the town. It cannot
// be asked whether it has, but it can be made to put it all together again,
// and that is done now and then as a finger comes down on the town: which is
// what anybody does who is looking for the buttons.

const CSS = `.k-afresh > :not(canvas) { will-change: transform; }`;

export function drawAfresh(host: HTMLElement): void {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  let last = -Infinity;
  const again = (e: PointerEvent): void => {
    const now = performance.now();
    if (
      !(e.target instanceof HTMLCanvasElement) ||
      now - last < AFRESH.every * 1000
    ) {
      return;
    }
    last = now;
    // Each of them on a sheet of its own for a moment, and then as it was.
    host.classList.add("k-afresh");
    setTimeout(() => host.classList.remove("k-afresh"), AFRESH.lasts * 1000);
  };
  host.addEventListener("pointerdown", again, {capture: true, passive: true});
}
