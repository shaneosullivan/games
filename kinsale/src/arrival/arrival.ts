import earthUrl from "../assets/globe.webp?inline";
import starsUrl from "../assets/globe-stars.webp?inline";
import coastUrl from "../assets/globe-coast.webp";
import britainUrl from "../assets/globe-britain.webp";
import europeUrl from "../assets/globe-europe.webp";
import munsterUrl from "../assets/globe-munster.webp";
import worldUrl from "../assets/globe-world.webp";
import {ARRIVAL} from "../config";
import {ProgressBar} from "../../../shared/progressBar";
import {drawn} from "../core/breathe";
import {t} from "../core/words";
import {Globe} from "./globe";
import type {FromGlobe, ToGlobe} from "./globe.worker";
import {tips} from "./tips";
import GlobeWorker from "./globe.worker?worker&inline";

// What there is to look at while the town is built: the Earth from far off,
// coming nearer as the work gets done, then a cloud, and out of the cloud the
// town.
//
// The page cannot draw while it is building, so this is drawn by a worker,
// straight to the screen. Where a browser has no way to do that, the page
// draws one picture between each piece of work and the next.

/** The way in towards the picture of the Earth: off at once, so that it is
 *  plain that it moves, and slower and slower, as there is no telling how long
 *  it has to last. */
function nearer(): string {
  const {closest, eager, seconds} = ARRIVAL.still;
  const steps = 24;
  return Array.from({length: steps + 1}, (_, k) => {
    const gone = 1 - Math.exp((-seconds * k) / steps / eager);
    const scale = 1 + (closest - 1) * gone;
    return `${((k / steps) * 100).toFixed(2)}% { transform: scale(${scale.toFixed(3)}); }`;
  }).join(" ");
}

// The Earth grows to many times the width of a phone. Anything that sticks out
// past the edge, seen or not, has Android take the page to be that wide: it
// said it was four times as wide as it was, and the town was then drawn
// sixteen times too big. So it is cut off here.
const CSS = `
.k-arrival { position: absolute; inset: 0; z-index: 50; background: #000;
  overflow: hidden; contain: strict;
  transition: opacity ${ARRIVAL.fadeOut}s ease-in-out; }
.k-arrival canvas { width: 100%; height: 100%; }
.k-arrival p { position: absolute; left: 0; right: 0; margin: 0;
  bottom: max(34px, calc(env(safe-area-inset-bottom) + 14px));
  text-align: center; color: #fff; font: 600 22px/1.2 system-ui, sans-serif;
  text-shadow: 0 1px 10px rgba(0,0,0,0.7); transition: opacity 500ms; }
.k-arrival .earth { position: absolute; left: 50%; top: 50%; width: 0;
  height: 0; }
.k-arrival .earth.nearer { animation: k-nearer ${ARRIVAL.still.seconds}s linear both; }
.k-arrival .earth.dive { transition:
  transform ${ARRIVAL.still.dive}s ease-in, opacity ${ARRIVAL.still.dive}s ease-in; }
.k-arrival .earth img { position: absolute; max-width: none;
  transform: translate(-50%, -50%); }
/* Drawn on the way in by the browser and not by the page, so that it comes up
   even if the page is too busy to do anything. */
.k-arrival .wait { bottom: max(70px, calc(env(safe-area-inset-bottom) + 50px));
  padding: 0 24px; font-size: 17px; font-weight: 500; opacity: 0;
  animation: k-wait 1s ${ARRIVAL.slowAfter}s forwards; }
.k-arrival .wait.now { animation-delay: 0s; }
@keyframes k-wait { to { opacity: 1; } }
.k-arrival .sharedbar { position: absolute; left: 50%; transform: translateX(-50%);
  bottom: max(104px, calc(env(safe-area-inset-bottom) + 84px)); }
.k-arrival.landing .sharedbar, .k-arrival.landing .wait { opacity: 0; animation: none; }
@keyframes k-nearer { ${nearer()} }
.k-arrival.landing p { opacity: 0; }
.k-arrival.gone { opacity: 0; pointer-events: none; }
`;

export interface Arrival {
  /** Whether whoever is looking has asked for things not to move about. */
  readonly still: boolean;
  /** Settles when the Earth is there to be seen. The heavy work should wait
   *  for that, as it keeps the graphics card from getting to anything else. */
  open(): Promise<void>;
  /** For work that goes on by itself, like a download: make for here, 0 to 1,
   *  and no further. */
  headFor(goal: number): void;
  /**
   * Call before each piece of work, with how much will be done when it is
   * finished, 0 to 1. The way down makes for there while the work goes on,
   * so that it keeps moving through the long pieces.
   */
  step(upTo: number): Promise<void>;
  /** The town is ready. Settles when there is only grey to be seen. */
  land(): Promise<void>;
  /** Clears the grey away, and everything here with it. */
  leave(): void;
}

const pause = (ms = 0): Promise<void> =>
  new Promise(done => setTimeout(done, ms));

/** With nothing to look at and nothing to wait for. Only for a dev build that
 *  is building part of the town: see core/nearby.ts. */
export function straightIn(): Arrival {
  return {
    still: true,
    async open() {},
    headFor() {},
    async step(upTo) {
      performance.mark(`kinsale ${upTo}`);
      await drawn();
    },
    async land() {},
    leave() {},
  };
}

/** `simply` is for a phone or a tablet, or a computer that is short of room. The Earth takes hundreds of megabytes
 *  to fly down to, just when the town needs them, so there it is only a
 *  picture that slowly comes nearer. */
export function arrive(
  host: HTMLElement,
  simply: boolean,
  /** The last try was too much, and there will be less of it this time. */
  fell: boolean,
): Arrival {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  const root = document.createElement("div");
  root.className = "k-arrival";
  const canvas = document.createElement("canvas");
  const words = document.createElement("p");
  words.setAttribute("role", "status");
  words.textContent = t("Welcome to Kinsale…");
  // A picture of the Earth just as it will first be drawn, to look at until
  // it has been.
  const earth = document.createElement("div");
  earth.className = "earth";
  const pieces = [
    [starsUrl, ARRIVAL.still.stars],
    [earthUrl, ARRIVAL.still.globe],
  ] as const;
  const images = pieces.map(([url, across]) => {
    const image = new Image();
    image.alt = "";
    image.src = url;
    image.style.width = `${across * 100}vmin`;
    return image;
  });
  earth.append(...images);
  const wait = document.createElement("p");
  wait.className = "wait";
  wait.classList.toggle("now", fell);
  wait.textContent = fell
    ? t("Making it a bit simpler for this device…")
    : t("It's a whole town, so this can take a minute…");
  root.append(earth, tips(), words, wait);
  // Only where there is no flight down to Kinsale to go by.
  const bar = simply ? new ProgressBar({width: 200}) : null;
  let shown = 0;
  let making = 0;
  let filling = 0;
  if (bar) {
    root.append(bar.root);
    // The steps are few and long, so it creeps on through each of them.
    filling = window.setInterval(() => {
      shown += (making - shown) * 0.04;
      bar.set(shown);
    }, 100);
  }
  host.appendChild(root);

  const [r, g, b] = ARRIVAL.grey.map(v => Math.round(v * 255));
  const goGrey = (): void => {
    root.style.background = `rgb(${r}, ${g}, ${b})`;
    canvas.style.visibility = "hidden";
  };

  const size = (): {width: number; height: number} => {
    const scale = Math.min(devicePixelRatio, ARRIVAL.pixelRatio);
    return {
      width: Math.max(1, Math.round(root.clientWidth * scale)),
      height: Math.max(1, Math.round(root.clientHeight * scale)),
    };
  };
  // A worker has no idea where the page is, so it is told in full.
  const full = (url: string): string => new URL(url, document.baseURI).href;
  const pictures = {
    world: full(worldUrl),
    europe: full(europeUrl),
    britain: full(britainUrl),
    munster: full(munsterUrl),
    coast: full(coastUrl),
  };
  // Not everybody's stomach likes to be flown at the ground. The Earth hangs
  // where it is for them, and the grey comes over it.
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let worker: Worker | null = null;
  let globe: Globe | null = null;
  let failed = false;
  let onGrey: () => void = () => {};
  let onFlying: () => void = () => {};
  const flying = new Promise<void>(done => {
    onFlying = done;
  });
  const tell = (message: ToGlobe, hand: Array<Transferable> = []): void =>
    worker?.postMessage(message, hand);

  /** The real one is there: take the picture away. */
  const real = (): void => {
    canvas.style.visibility = "visible";
    earth.remove();
  };
  if (simply) {
    void Promise.all(images.map(i => i.decode()))
      .then(() => {
        // The browser does the moving, and goes on with it while the page is
        // busy.
        earth.classList.toggle("nearer", !still);
      })
      .catch(() => {
        // Then there are only the words to look at.
      })
      // Two frames on it is on the screen, where building cannot stop it.
      .then(() =>
        requestAnimationFrame(() => requestAnimationFrame(() => onFlying())),
      );
  } else if ("transferControlToOffscreen" in canvas) {
    worker = new GlobeWorker();
    worker.onmessage = ({data}: MessageEvent<FromGlobe>) => {
      failed = data === "failed";
      if (data === "flying") {
        real();
      }
      onFlying();
      if (data !== "flying") {
        onGrey();
      }
    };
    worker.onerror = () => {
      failed = true;
      onFlying();
      onGrey();
    };
    const sheet = canvas.transferControlToOffscreen();
    tell({say: "start", canvas: sheet, pictures, ...size()}, [sheet]);
  } else {
    try {
      globe = new Globe(canvas, pictures);
      const {width, height} = size();
      globe.resize(width, height);
    } catch {
      failed = true;
    }
  }
  const resize = (): void => {
    const {width, height} = size();
    tell({say: "resize", width, height});
    globe?.resize(width, height);
  };
  if (!simply) {
    canvas.style.visibility = "hidden";
    root.prepend(canvas);
  }
  window.addEventListener("resize", resize);
  const headFor = (goal: number): void => {
    making = Math.max(making, goal);
    if (!still) {
      tell({say: "headFor", goal});
      globe?.headFor(goal);
    }
  };

  return {
    still,
    headFor,
    async open() {
      if (worker || simply) {
        await Promise.race([flying, pause(ARRIVAL.curtain * 1000)]);
      }
    },
    async step(upTo) {
      // For seeing where the time goes, in a browser's own tools.
      performance.mark(`kinsale ${upTo}`);
      headFor(upTo);
      globe?.frame(performance.now());
      if (globe?.ready) {
        real();
      }
      await drawn();
    },
    async land() {
      clearInterval(filling);
      root.classList.add("landing");
      if (simply) {
        goGrey();
        if (!still) {
          // On from wherever it has got to.
          earth.style.transform = getComputedStyle(earth).transform;
          earth.classList.remove("nearer");
          earth.getBoundingClientRect();
        }
        earth.classList.add("dive");
        earth.style.opacity = "0";
        if (!still) {
          earth.style.transform = `scale(${ARRIVAL.still.into})`;
        }
        await pause(ARRIVAL.still.dive * 1000);
        return;
      }
      if (still || failed) {
        goGrey();
        return;
      }
      // Whatever becomes of the picture, the town is not kept waiting for it.
      const grey = new Promise<void>(done => {
        onGrey = done;
      });
      tell({say: "land"});
      if (globe) {
        const drawn = globe;
        drawn.land();
        const draw = (now: number): void => {
          if (drawn.frame(now)) {
            onGrey();
          } else {
            requestAnimationFrame(draw);
          }
        };
        requestAnimationFrame(draw);
      }
      await Promise.race([grey, pause(ARRIVAL.patience * 1000)]);
      goGrey();
    },
    leave() {
      window.removeEventListener("resize", resize);
      tell({say: "leave"});
      globe?.dispose();
      root.classList.add("gone");
      // Not `transitionend`, which never comes if the page is put away.
      setTimeout(
        () => {
          root.remove();
          style.remove();
        },
        ARRIVAL.fadeOut * 1000 + 200,
      );
    },
  };
}
