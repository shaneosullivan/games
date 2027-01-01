// What sort of thing the game is running on, and how much to ask of it at
// first. A browser will not say outright, so this goes by several hints, none
// of them good alone. It is only where to begin: what really happened here
// before counts for more (core/careful.ts), and what is slow once it is
// running is given up as it goes (render/ease.ts).

import type {Quality} from "../config";

/** The ways the town can be drawn, best first. */
export const LEVELS = ["high", "fine", "tablet", "light", "least"] as const;
export const LAST = LEVELS.length - 1;
export const FINE = LEVELS.indexOf("fine");
const TABLET = LEVELS.indexOf("tablet");
const LIGHT = LEVELS.indexOf("light");

export interface Device {
  /** A phone or a tablet, and not a computer. */
  touch: boolean;
  apple: boolean;
  /** What the graphics chip calls itself, or nothing if it will not say. */
  gpu: string;
  /** The widest picture it can hold, dots. */
  widest: number;
  /** Gigabytes of memory, or 0 where the browser will not say: only Chrome
   *  and its like do, and in round numbers. */
  memory: number;
}

/** Chips that only phones and tablets have. */
const POCKET = /adreno|mali|immortalis|powervr|xclipse|apple gpu/i;
/** No graphics chip at all: the processor is standing in for one. */
const PRETEND = /swiftshader|llvmpipe|softpipe|basic render|software/i;
/** The best phones of 2020 or so, and since. */
const QUICK =
  /adreno.*\b(6[5-9]\d|7[3-9]\d|8[3-9]\d)\b|mali-g(7[6-9]|7\d\d|9\d\d)\b|immortalis|xclipse 9/i;
/** What cheaper phones have, new ones too. */
const SLOW =
  /adreno.*\b([2-5]\d\d|6[01]\d)\b|mali-(4|t|g31|g5[127])|powervr|xclipse 5/i;
/** The graphics that come free with a laptop's processor. */
const SPARE = /intel.*(\bu?hd graphics|gma)|vega (3|6|8)\b/i;

/** Whether it is a phone or a tablet. "Has no hover" is the proper thing to
 *  ask, and is not enough: a good many Android phones, Samsung's for one, say
 *  that they have. They were then given the town as a big computer has it,
 *  and stopped dead. And a tablet will say it is a computer, to be shown the
 *  whole of a page: an iPad that it is a Mac, an Android one that it is Linux. */
function isTouch(gpu: string): boolean {
  const {userAgent, maxTouchPoints} = navigator;
  return (
    /Android|iPhone|iPad|iPod/.test(userAgent) ||
    matchMedia("(hover: none)").matches ||
    (maxTouchPoints > 1 && (/Mac/.test(userAgent) || POCKET.test(gpu)))
  );
}

/** Looks it over. Null if it cannot draw anything like this at all. */
export function lookAtDevice(): Device | null {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) {
    return null;
  }
  const named = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = String(
    gl.getParameter(named ? named.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "",
  );
  const widest = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 0;
  // Only so many of these are allowed, and the town wants one.
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  const {deviceMemory} = navigator as {deviceMemory?: number};
  const touch = isTouch(gpu);
  return {
    touch,
    apple: touch && /Mac|iP/.test(navigator.userAgent),
    gpu,
    widest,
    memory: deviceMemory ?? 0,
  };
}

/** The screens of the iPad Pros with an M4 or better, which no iPad before
 *  them had. */
const QUICK_IPADS = ["834x1210", "1032x1376"];

/** Whether it is an iPad that is not plainly an M4 or better. The rest are too
 *  slow for more than the light town. An iPad will not say which chip it has,
 *  so this goes by the screen; the M4 iPad Air has the same one as those
 *  before it, and so is counted here too. */
function isSlowIpad(): boolean {
  return (
    !/iPhone|iPod/.test(navigator.userAgent) && !QUICK_IPADS.includes(shape())
  );
}

/** The screen in points, short side first. */
function shape(): string {
  const {width, height} = screen;
  return `${Math.min(width, height)}x${Math.max(width, height)}`;
}

/** The screens of the iPhone 16 Pro and 17 and since, the biggest of each, and
 *  the Air: none slower has one of them. The plain 16 is as quick, but has the
 *  same one as a 14 Pro. */
const QUICK_IPHONES = ["402x874", "440x956", "420x912"];
/** And the Androids to match: the chips of 2025 and since. */
const QUICKEST = /adreno.*\b8[3-9]\d\b|immortalis-g9[2-9]\d/i;

/** Whether it can be given more than an iPad can. */
function isQuickest(d: Device): boolean {
  if (/iPhone/.test(navigator.userAgent)) {
    return QUICK_IPHONES.includes(shape());
  }
  return !d.apple && QUICKEST.test(d.gpu) && d.memory >= 8;
}

/** How many dots to draw to each point of a page this big. */
export function dotsToPoint(
  quality: Quality,
  wide: number,
  tall: number,
): number {
  const room = Math.sqrt((quality.dots * 1e6) / Math.max(1, wide * tall));
  return Math.min(window.devicePixelRatio, Math.max(quality.pixelRatio, room));
}

/** Which of LEVELS to begin with. */
export function firstLevel(d: Device, slowIpad = isSlowIpad()): number {
  if (PRETEND.test(d.gpu)) {
    return LAST;
  }
  // 8192 is the picture of the ground that a computer is given.
  const small = d.widest < 8192;
  const memory = d.memory || Infinity;
  if (!d.touch) {
    return small || memory <= 4 || SPARE.test(d.gpu) ? TABLET : 0;
  }
  if (isQuickest(d)) {
    return FINE;
  }
  if (d.apple) {
    return slowIpad ? LIGHT : TABLET;
  }
  if (memory <= 2) {
    return LAST;
  }
  if (SLOW.test(d.gpu)) {
    return memory <= 3 ? LAST : LIGHT;
  }
  // A phone with 6 GB often says 4, so a good chip is worth more than that.
  return !small && (QUICK.test(d.gpu) || memory > 4) ? TABLET : LIGHT;
}

/** For trying the others out: `?quality=light`, or any of LEVELS. */
export function askedFor(): number | null {
  const name = new URLSearchParams(location.search).get("quality");
  const level = (LEVELS as ReadonlyArray<string | null>).indexOf(name);
  return level < 0 ? null : level;
}
