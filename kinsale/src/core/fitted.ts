import {FIT} from "../config";
import {layOutAgain, outOfDate} from "./turned";

/** Keeps what is drawn the size of the page, and the page the size of the
 *  screen. `resize` is called at once, and whenever that changes. */
export function keepFitted(app: HTMLElement, resize: () => void): void {
  window.addEventListener("resize", resize);
  // An iPad can change the size of the page without a word to it, while a
  // picture is taken of the screen or somebody is away in another app: so what
  // it is drawn in is watched itself, and looked at again when they are back.
  let was = "";
  let nudges = 0;
  const refit = (): void => {
    const {documentElement: page, body} = document;
    const right = outOfDate({
      wide: window.innerWidth,
      tall: window.innerHeight,
    });
    for (const {style} of [page, body, app]) {
      style.width = right ? `${right.wide}px` : "";
      style.height = right ? `${right.tall}px` : "";
    }
    if (right && nudges < FIT.nudges && !document.hidden) {
      nudges++;
      layOutAgain();
    } else if (!right) {
      nudges = 0;
    }
    const now = `${app.clientWidth} ${app.clientHeight}`;
    if (now !== was && !document.hidden) {
      was = now;
      resize();
    }
  };
  refit();
  new ResizeObserver(refit).observe(app);
  window.addEventListener("pageshow", refit);
  document.addEventListener("visibilitychange", refit);
  window.addEventListener("orientationchange", refit);
  window.setInterval(refit, FIT.every);
}
