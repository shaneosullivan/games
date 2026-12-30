import {ARRIVAL, DEV} from "../config";
import {t} from "../core/words";

// What the hidden settings for whoever is making the game can put in the top
// corner: how many pictures a second there are, and where on the Earth this is.
// With either of them go the way they are looking, and the place a double tap is
// taking them to, for as long as it is.
// ui/dressing.ts has the switches, and the way in to them.

/** `on` is whether the switches are to be seen in the settings at all. */
export interface Dev {
  on: boolean;
  fps: boolean;
  spot: boolean;
}

const KEY = "kinsale.dev";

export function keptDev(): Dev {
  try {
    const was = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Dev>;
    return {
      on: was?.on === true,
      fps: was?.fps === true,
      spot: was?.spot === true,
    };
  } catch {
    // Nothing kept, or nothing that can be read.
    return {on: false, fps: false, spot: false};
  }
}

export function keepDev(dev: Dev): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(dev));
  } catch {
    // Not allowed to keep anything. It lasts until the page is closed.
  }
}

/** Metres to a degree here, and from there to a place in the world: the same
 *  sums as `toLat` and `toLon` in tools/geo.mjs, which laid the map out. */
const PHI = (ARRIVAL.lat * Math.PI) / 180;
const PER_LAT =
  111132.92 - 559.82 * Math.cos(2 * PHI) + 1.175 * Math.cos(4 * PHI);
const PER_LON = 111412.84 * Math.cos(PHI) - 93.5 * Math.cos(3 * PHI);
const latOf = (z: number): number => ARRIVAL.lat - z / PER_LAT;
const lonOf = (x: number): number => ARRIVAL.lon + x / PER_LON;

const POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;

/** As a compass has it: 0 is north, and 90 is east. */
function facing(yaw: number): string {
  const turned = Math.round((-yaw * 180) / Math.PI) % 360;
  const degrees = (turned + 360) % 360;
  const point = POINTS[Math.round(degrees / 45) % POINTS.length];
  return `${point} ${degrees}°`;
}

// It is still to be seen with the settings open, unlike the rest of what is up
// there, or a switch would seem to have done nothing.
const CSS = `
.k-readout { position: absolute; pointer-events: none; visibility: visible;
  top: max(12px, env(safe-area-inset-top));
  left: calc(max(12px, env(safe-area-inset-left)) + var(--home) + 126px);
  padding: 6px 10px; border-radius: 12px; background: rgba(10,25,40,0.66);
  color: #fff; font: 600 14px/1.35 ui-monospace, Menlo, monospace;
  white-space: pre; }
.k-readout[hidden] { display: none; }
/* Nor is there room beside the way home on one held upright. */
@media (max-width: 480px) {
  .k-among .k-readout { top: calc(max(12px, env(safe-area-inset-top)) + 62px);
    left: max(12px, env(safe-area-inset-left)); }
}
/* A phone on its side has the little map there. */
@media (max-height: 480px) {
  .k-readout { top: calc(max(12px, env(safe-area-inset-top)) + 62px);
    left: max(12px, env(safe-area-inset-left)); }
}
`;

export class Readout {
  private readonly box = document.createElement("div");
  private dev: Dev = {on: false, fps: false, spot: false};
  private frames = 0;
  private since = 0;
  private fps = 0;

  constructor(hud: HTMLElement) {
    const sheet = document.createElement("style");
    sheet.textContent = CSS;
    document.head.append(sheet);
    this.box.className = "k-readout";
    this.box.hidden = true;
    hud.append(this.box);
  }

  show(dev: Dev): void {
    if (dev.fps && !this.dev.fps) {
      this.frames = this.since = this.fps = 0;
    }
    this.dev = {...dev};
    this.box.hidden = !dev.fps && !dev.spot;
    this.box.textContent = "";
  }

  /** Once for every picture, with the time as the browser has it: the game's
   *  own is held back when a picture is very late, and would flatter it. */
  frame(
    now: number,
    at: {x: number; z: number},
    yaw: number,
    goal: {x: number; z: number} | null,
  ): void {
    if (this.box.hidden) {
      return;
    }
    if (!this.since) {
      this.since = now;
    } else {
      this.frames++;
    }
    const gone = now - this.since;
    // Writing it is work too, so not for every picture.
    if (gone < DEV.every * 1000 && this.box.textContent) {
      return;
    }
    if (gone > 0) {
      this.fps = (this.frames * 1000) / gone;
      this.since = now;
      this.frames = 0;
    }
    const lines: Array<string> = [];
    if (this.dev.fps) {
      lines.push(`${this.fps ? Math.round(this.fps) : "–"} ${t("FPS")}`);
    }
    if (this.dev.spot) {
      lines.push(
        latOf(at.z).toFixed(DEV.places),
        lonOf(at.x).toFixed(DEV.places),
      );
    }
    lines.push(facing(yaw));
    if (goal) {
      lines.push(
        `→ ${latOf(goal.z).toFixed(DEV.places)}`,
        `  ${lonOf(goal.x).toFixed(DEV.places)}`,
      );
    }
    this.box.textContent = lines.join("\n");
  }
}
