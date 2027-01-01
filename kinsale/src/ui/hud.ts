import {EXPERIENCES, PLACES} from "../config";
import chofterUrl from "../assets/chofter.png";
import {amongOthers} from "../core/home";
import {t} from "../core/words";
import {copyText} from "./sharing";
import {tapAnyway} from "../../../shared/tapAnyway";

// What is on the glass besides the town: things to do and places to jump to, two
// buttons for up and down, and the credit the map data asks for.
//
// The first two would cover too much of the view, so they are put away behind
// one button in the corner, and spring out of it when it is pressed.

/** Milliseconds between one place setting off and the next. */
const STAGGER = 28;

/** A finger that has gone further than this, pixels, was pushing the list and
 *  not choosing from it. */
const SLID = 12;

/** For ui/previews.ts, which draws the pictures on the big buttons: the mark
 *  that they are out, and how round their corners are. */
export const HUD = {
  open: "k-choosing",
  primed: "k-primed",
  round: 20,
  /** The list of them is being pushed: each has a still of its picture. */
  still: "k-stills",
} as const;

/** A pin on a map. It is on the card in arrival/tips.ts too. */
export const PIN = `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
  <path fill="currentColor" fill-rule="evenodd" d="M12 2a7.5 7.5 0 0 0-7.5 7.5
  C4.5 15 12 22 12 22s7.5-7 7.5-12.5A7.5 7.5 0 0 0 12 2Zm0 4.7a2.8 2.8 0 1 1 0
  5.6 2.8 2.8 0 0 1 0-5.6Z"/></svg>`;

/** Two links of a chain, and a tick. */
const LINK = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none"
  stroke="currentColor" stroke-width="2.4" stroke-linecap="round"
  stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4.5 4.5 0 0 0 6.6.4
  l3-3a4.6 4.6 0 0 0-6.5-6.5L11.6 6.4M14 10a4.5 4.5 0 0 0-6.6-.4l-3 3a4.6
  4.6 0 0 0 6.5 6.5l1.5-1.5"/></svg>`;
const TICK = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none"
  stroke="currentColor" stroke-width="3.4" stroke-linecap="round"
  stroke-linejoin="round" aria-hidden="true"><path
  d="M4.5 12.5l5 5 10-11"/></svg>`;

/** The least height of one of the things to do, points, and the height of screen
 *  under which they may not all fit at that: nine of them, the gaps, the heading
 *  and the most that a phone keeps for itself at the top and bottom. */
const LEAST = 50;
const SHORT = EXPERIENCES.length * (LEAST + 12) + 190;

/** How long it says that it is copied, milliseconds. */
const TOLD = 2000;

const CSS = `
/* --home is the room that the way back to the other games takes up. */
/* --tall is as much of the screen as can be seen, and --each the most that one
   of the things to do can have of it, with every one of them on it at once: what
   is left under the heading, less the gaps between them and the edges. */
.k-hud { --home: 0px; --tall: 100vh; --gap: 12px;
  --over: calc(calc(env(safe-area-inset-top) + 12px) + 91px);
  --each: calc((var(--tall) - var(--over) -
    max(12px, env(safe-area-inset-bottom)) -
    ${EXPERIENCES.length - 1} * var(--gap)) / ${EXPERIENCES.length});
  position: absolute; inset: 0; pointer-events: none;
  font: 600 17px/1 system-ui, -apple-system, sans-serif; color: #fff; }
.k-hud button { pointer-events: auto; font: inherit; color: inherit;
  border: 2px solid rgba(255,255,255,0.55); background: rgba(20,40,60,0.42);
  border-radius: 999px; padding: 12px 18px;
  -webkit-tap-highlight-color: transparent; touch-action: none; }
@supports (height: 100dvh) { .k-hud { --tall: 100dvh; } }
.k-hud.k-among { --home: 62px; }
.k-home { position: absolute; display: grid; place-items: center;
  top: calc(env(safe-area-inset-top) + 12px);
  left: max(12px, env(safe-area-inset-left));
  width: 52px; height: 52px; pointer-events: auto;
  -webkit-tap-highlight-color: transparent; -webkit-touch-callout: none; }
.k-home img { display: block; width: 46px; height: 46px; border-radius: 12px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.3); }
.k-home:active { transform: scale(0.94); }
.k-hud .k-toggle { display: grid; place-items: center; position: absolute;
  top: calc(env(safe-area-inset-top) + 12px);
  left: calc(max(12px, env(safe-area-inset-left)) + var(--home));
  width: 52px; height: 52px; padding: 0; }
.k-toggle svg { transition: transform 380ms cubic-bezier(0.34,1.7,0.5,1); }
.k-toggle[aria-expanded="true"] svg { transform: scale(1.18) rotate(-14deg); }
/* What there is to do on the left, and where there is to go on the right. */
.k-places { position: absolute; left: 0; right: 0; display: flex;
  gap: 22px; align-items: flex-start; box-sizing: border-box;
  top: calc(calc(env(safe-area-inset-top) + 12px) + 62px);
  padding: 0 max(12px, env(safe-area-inset-right)) 0
    max(12px, env(safe-area-inset-left)); }
.k-places h2 { margin: 0 0 10px; font: inherit; font-size: 15px;
  text-shadow: 0 1px 4px rgba(0,20,40,0.75); }
.k-doing { flex: none; width: 216px; }
.k-tries { display: flex; flex-direction: column; gap: var(--gap); }
/* Where they may not all fit, that is a list to push up and down too. It goes to
   the bottom of the screen, with room round it for the shadows. Only there, as
   on a big screen they would be cut off as they fly out of the pin. How much of
   each end fades away is set by ui/previews.ts, which has to do the same to the
   pictures. */
@media (max-height: ${SHORT}px) {
  .k-tries { box-sizing: border-box; margin: -8px -12px 0;
    padding: 8px 12px max(12px, env(safe-area-inset-bottom));
    max-height: calc(var(--tall) - var(--over) + 8px);
    overflow: hidden auto; overscroll-behavior: contain; touch-action: pan-y;
    -webkit-overflow-scrolling: touch; scrollbar-width: none;
    --fade: linear-gradient(transparent, #000 var(--above, 0px),
      #000 calc(100% - var(--below, 0px)), transparent);
    -webkit-mask-image: var(--fade); mask-image: var(--fade); }
  .k-tries::-webkit-scrollbar { display: none; }
  .k-choosing .k-tries { pointer-events: auto; }
}
.k-going { flex: 0 1 372px; min-width: 0; }
/* A list to push up and down, about as tall as what is beside it. It stops in
   the middle of a row and fades away, which is how anybody can tell that there
   is more; the room under the last one is for it to come clear of that. */
.k-spots { display: grid; gap: 8px; align-content: start;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  box-sizing: border-box; margin: -6px;
  max-height: min(324px, calc(100vh - 238px)); padding: 6px 6px 40px;
  overflow: hidden auto; overscroll-behavior: contain; touch-action: pan-y;
  -webkit-overflow-scrolling: touch; scrollbar-width: none;
  pointer-events: none;
  -webkit-mask-image: linear-gradient(#000 calc(100% - 40px), transparent);
  mask-image: linear-gradient(#000 calc(100% - 40px), transparent); }
/* Anywhere at all, for whoever cannot choose. */
/* And beside it, somewhere of their own for somebody else to go. */
.k-pair { display: flex; gap: 8px; margin-bottom: 14px; }
.k-hud .k-pair button { flex: 1 1 0; min-width: 0; min-height: 50px;
  padding: 0 8px; font-size: 15px; line-height: 1.12; font-weight: 800;
  text-wrap: balance; }
.k-hud .k-touring { background: linear-gradient(#5cc4f2, #1f7ae0);
  border-color: #cdeaff; box-shadow: 0 6px 20px rgba(0,20,40,0.3); }
.k-hud .k-touring:active { background: #1f7ae0; }
.k-hud .k-lucky {
  color: #3a2600; background: linear-gradient(#ffe27a, #ffb921);
  border-color: #fff3c4; box-shadow: 0 6px 20px rgba(0,20,40,0.3); }
.k-hud .k-lucky:active { background: #ffb921; }
/* It has two faces, and the one that says it is done comes up from below. */
.k-hud .k-share { display: grid; width: 100%; min-height: 46px; padding: 0;
  margin-bottom: 14px; overflow: hidden; white-space: nowrap;
  background: rgba(20,40,60,0.72); }
.k-share span { grid-area: 1 / 1; display: flex; align-items: center;
  justify-content: center; gap: 8px; border-radius: 999px;
  transition: transform 340ms cubic-bezier(0.34,1.4,0.64,1), opacity 200ms; }
.k-share .k-told { background: #1f9d55; transform: translateY(105%);
  opacity: 0; }
.k-share.no .k-told { background: #b3402e; }
.k-share.told .k-told { transform: none; opacity: 1; }
.k-share.told .k-ask { transform: translateY(-105%); opacity: 0; }
.k-share.no svg { display: none; }
.k-spots::-webkit-scrollbar { display: none; }
.k-choosing .k-spots { pointer-events: auto; }
.k-hud .k-spots button { padding: 12px 8px; white-space: nowrap;
  touch-action: pan-y; }
/* The picture is behind it, on the canvas: see ui/previews.ts. */
.k-hud .k-tries button { position: relative; height: min(136px, var(--each));
  flex: none; min-height: ${LEAST}px;
  padding: 0;
  touch-action: pan-y;
  border-radius: ${HUD.round}px; background: none;
  box-shadow: 0 6px 20px rgba(0,20,40,0.3); }
.k-hud .k-tries button:active { background: rgba(255,255,255,0.25); }
.k-hud .k-tries button[hidden] { display: none; }
/* Over its border, which is in the still as well. */
.k-tries canvas { display: none; position: absolute; inset: -2px;
  width: calc(100% + 4px); height: calc(100% + 4px);
  border-radius: ${HUD.round}px; pointer-events: none; }
.k-tries.${HUD.still} canvas { display: block; }
.k-tries span { position: absolute; left: 14px; bottom: 12px; font-size: 18px;
  text-shadow: 0 1px 3px rgba(0,0,0,0.6); }
@media (max-width: 560px) {
  .k-places { gap: 12px; }
  .k-doing { width: 136px; }
  .k-hud .k-tries button { height: min(108px, var(--each)); }
  .k-tries span { left: 11px; bottom: 10px; font-size: 15px; }
  .k-hud .k-pair button { font-size: 13px; padding: 0 4px; }
  .k-spots { gap: 7px; max-height: min(300px, calc(100vh - 238px)); }
  .k-hud .k-share { font-size: 14px; }
  .k-hud .k-spots button { font-size: 13px; padding: 12px 2px; }
}
/* Getting on and off has the same bit of the screen, and waits its turn. */
.k-choosing .k-ride, .k-choosing ~ .k-ride { visibility: hidden; }
/* Shut, each sits shrunk to nothing on the pin; --dx and --dy are the way
   there from its own place. The curve runs past the end and comes back. */
.k-pop { opacity: 0; visibility: hidden; pointer-events: none;
  transform: translate(var(--dx, 0), var(--dy, 0)) scale(0.1);
  transition: transform 200ms ease-in, opacity 160ms ease-in 40ms,
    visibility 0s 200ms; }
.k-choosing .k-pop { opacity: 1; visibility: visible;
  pointer-events: auto; transform: none;
  transition: transform 480ms cubic-bezier(0.34,1.56,0.64,1) var(--wait, 0ms),
    opacity 140ms ease-out var(--wait, 0ms), visibility 0s; }
/* Sideways there is no height to spare, but there is room beside the pin. */
@media (max-height: 480px) {
  .k-hud { --gap: 8px; --over: calc(calc(env(safe-area-inset-top) + 12px) + 29px); }
  .k-places { top: calc(env(safe-area-inset-top) + 12px);
    padding-left: calc(max(12px, env(safe-area-inset-left)) + 62px +
      var(--home));
    /* And the thanks, the sound and the settings are at the other end. */
    padding-right: calc(max(12px, env(safe-area-inset-right)) + 192px); }
  .k-doing { width: 150px; }
  .k-hud .k-tries button { height: min(104px, var(--each)); }
  .k-tries span { bottom: 9px; font-size: 16px; }
  .k-going { flex-basis: 460px; }
  .k-spots { grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
    max-height: min(248px, calc(100vh - 170px)); }
  .k-hud .k-share { min-height: 40px; margin-bottom: 10px; font-size: 15px; }
  .k-hud .k-pair button { min-height: 44px; }
  .k-hud .k-spots button { font-size: 14px; padding: 11px 4px; }
}
/* Unless there is not room for both: then those wait until the places are put
   away again. */
@media (max-height: 480px) and (max-width: 820px) {
  .k-places { padding-right: max(12px, env(safe-area-inset-right)); }
  .k-choosing .k-thanks, .k-choosing ~ .k-sound,
  .k-choosing ~ .k-dress .k-cog { visibility: hidden; }
  .k-hud .k-pair button { font-size: 14px; }
}
@media (prefers-reduced-motion: reduce) {
  .k-hud .k-pop, .k-hud .k-toggle svg, .k-hud .k-share * { transition: none !important; }
}
/* The switch all the games have, beside the settings. */
.k-sound { position: absolute; width: 52px; height: 52px;
  top: calc(env(safe-area-inset-top) + 12px);
  right: calc(max(12px, env(safe-area-inset-right)) + 64px);
  -webkit-tap-highlight-color: transparent; }
/* A phone held upright has no room for it, and it is in the settings there. But
   not in a kart or in the pub, where there are no settings to be got at. */
@media (orientation: portrait) and (max-width: 640px) {
  :not(.k-driving, .k-in-pub) > .k-sound { display: none; }
}
.k-hud button:active, .k-hud button.held { background: rgba(255,255,255,0.35); }
.k-lift { position: absolute; right: max(18px, env(safe-area-inset-right));
  bottom: max(26px, env(safe-area-inset-bottom)); display: flex;
  flex-direction: column; gap: 14px; }
.k-lift button { width: 76px; height: 76px; padding: 0; font-size: 30px; }
/* The stick goes too while they choose: main.ts sees to that. */
.k-choosing .k-lift { visibility: hidden; }
/* They have knelt for long enough: up. */
.k-hud.k-primed .k-lift button:first-child { color: #3a2600;
  background: #ffc83a; border-color: #fff3c4; transform: scale(1.1);
  box-shadow: 0 0 22px 6px rgba(255,205,70,0.75); }
.k-hud.driving .k-lift, .k-hud:not(.driving) .k-brake { display: none; }
/* As big as the stick's ring, being the other half of it. */
.k-hud .k-brake { position: absolute; width: 136px; height: 136px; padding: 0;
  border-radius: 50%; right: max(24px, env(safe-area-inset-right));
  bottom: max(28px, env(safe-area-inset-bottom)); }
.k-hud .k-brake svg { display: block; width: 64px; height: 64px; margin: auto; }
.k-hud .k-brake.held { background: rgba(224,72,40,0.85);
  transform: scale(0.94); }
.k-credit { position: absolute; left: 50%; transform: translateX(-50%);
  bottom: max(6px, env(safe-area-inset-bottom));
  font: 400 11px/1.2 system-ui, sans-serif; color: rgba(255,255,255,0.8);
  text-shadow: 0 1px 2px rgba(0,0,0,0.6); white-space: nowrap; }
`;

/** The light on a dashboard for it: a wheel, with a shoe either side. */
const HANDBRAKE = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor"
  stroke-width="3.6" stroke-linecap="round" aria-hidden="true">
  <circle cx="24" cy="24" r="13"/><path d="M24 17v8.5M24 31v.1"/>
  <path d="M9.5 10a20 20 0 0 0 0 28M38.5 10a20 20 0 0 1 0 28"/></svg>`;

export type Place = (typeof PLACES)[number];
export type Experience = (typeof EXPERIENCES)[number]["id"];

/** The Chofter mark in the corner, and the way back to all of the games: the
 *  same picture in the same place as in the others. */
function homeLink(): HTMLAnchorElement {
  const link = document.createElement("a");
  link.className = "k-home ui-interactive";
  link.href = "/";
  link.title = t("All the Chofter games");
  link.setAttribute("aria-label", t("All the Chofter games"));
  const picture = document.createElement("img");
  picture.src = chofterUrl;
  picture.alt = "";
  picture.draggable = false;
  link.appendChild(picture);
  tapAnyway(link);
  return link;
}

export function buildHud(
  host: HTMLElement,
  goTo: (place: Place) => void,
  goTry: (what: Experience) => void,
  goAnywhere: () => void,
  makeTour: () => void,
  /** The address of where they are. */
  linkHere: () => string,
  setLift: (lift: number) => void,
  setBrake: (pulled: boolean) => void,
): HTMLElement {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);

  const root = document.createElement("div");
  root.className = "k-hud";

  const places = document.createElement("div");
  places.className = "k-places";
  const toggle = document.createElement("button");
  toggle.className = "k-toggle ui-interactive";
  toggle.innerHTML = PIN;
  toggle.setAttribute("aria-label", t("Places"));
  const show = (open: boolean): void => {
    // Measured each time: turning a phone round lays them out afresh.
    if (open) {
      spots.scrollTop = 0;
      tries.scrollTop = 0;
    }
    const pin = toggle.getBoundingClientRect();
    const home = places.getBoundingClientRect();
    const all = [...places.querySelectorAll<HTMLElement>(".k-pop")];
    all.forEach((child, i) => {
      const {style, offsetLeft, offsetTop, offsetWidth, offsetHeight} = child;
      const x = home.left + offsetLeft + offsetWidth / 2;
      const up =
        [spots, tries].find(list => list.contains(child))?.scrollTop ?? 0;
      const y = home.top + offsetTop - up + offsetHeight / 2;
      style.setProperty("--dx", `${pin.left + pin.width / 2 - x}px`);
      style.setProperty("--dy", `${pin.top + pin.height / 2 - y}px`);
      style.setProperty("--wait", `${i * STAGGER}ms`);
    });
    // So that they set off from the pin, and not from where they last were.
    void places.offsetWidth;
    root.classList.toggle(HUD.open, open);
    toggle.setAttribute("aria-expanded", String(open));
  };
  toggle.addEventListener("pointerdown", e => {
    e.stopPropagation();
    show(!root.classList.contains(HUD.open));
  });
  /** A column with a heading, and what its buttons go in. */
  const column = (name: string, className: string, list: string): Element => {
    const side = document.createElement("div");
    side.className = className;
    const heading = document.createElement("h2");
    heading.className = "k-pop";
    heading.textContent = t(name);
    const inner = document.createElement("div");
    inner.className = list;
    side.append(heading, inner);
    places.appendChild(side);
    return inner;
  };
  // Once the finger is up again: it may only be there to push the list.
  const choice = (go: () => void, stays = false): HTMLButtonElement => {
    const button = document.createElement("button");
    // The stick leaves alone anything marked as a control of its own.
    button.className = "k-pop ui-interactive";
    let [downX, downY] = [0, 0];
    let slid = false;
    button.addEventListener("pointerdown", e => {
      e.stopPropagation();
      [downX, downY] = [e.clientX, e.clientY];
      slid = false;
    });
    for (const kind of ["pointermove", "pointerup"] as const) {
      button.addEventListener(kind, e => {
        const [x, y] = [e.clientX - downX, e.clientY - downY];
        slid ||= x * x + y * y > SLID * SLID;
      });
    }
    button.addEventListener("click", e => {
      e.stopPropagation();
      if (slid) {
        return;
      }
      go();
      if (!stays) {
        show(false);
      }
    });
    tapAnyway(button);
    return button;
  };
  const tries = column("Experiences", "k-doing", "k-tries");
  for (const {id, name} of EXPERIENCES) {
    const button = choice(() => goTry(id));
    button.dataset.try = id;
    // Until there is one, and a picture of it.
    button.hidden = true;
    const label = document.createElement("span");
    label.textContent = t(name);
    button.append(label);
    tries.append(button);
  }
  const spots = column("Places", "k-going", "k-spots");
  const share = choice(() => {
    void copyText(linkHere()).then(done => {
      told.innerHTML = TICK;
      told.append(t(done ? "Copied!" : "Could not copy"));
      share.classList.toggle("no", !done);
      share.classList.remove("told");
      // Again from the start, if it is pressed twice.
      void share.offsetWidth;
      share.classList.add("told");
      clearTimeout(untold);
      untold = window.setTimeout(() => share.classList.remove("told"), TOLD);
    });
  }, true);
  share.classList.add("k-share");
  const ask = document.createElement("span");
  ask.className = "k-ask";
  ask.innerHTML = LINK;
  ask.append(t("Share this place"));
  const told = document.createElement("span");
  told.className = "k-told";
  told.setAttribute("role", "status");
  share.append(ask, told);
  let untold = 0;
  spots.parentElement?.prepend(share);
  // Over the list and not in it, so that it is there however far down that is.
  const lucky = choice(goAnywhere);
  lucky.classList.add("k-lucky");
  lucky.textContent = `🍀 ${t("I'M FEELING LUCKY")}`;
  const touring = choice(makeTour);
  touring.classList.add("k-touring");
  touring.textContent = `📜 ${t("Create a Tour")}`;
  const pair = document.createElement("div");
  pair.className = "k-pair";
  pair.append(lucky, touring);
  spots.before(pair);
  // Between them is still the list, and not the town behind it.
  for (const list of [spots, tries]) {
    list.classList.add("ui-interactive");
    for (const kind of ["pointerdown", "wheel"]) {
      list.addEventListener(kind, e => e.stopPropagation(), {passive: true});
    }
  }
  for (const place of PLACES) {
    const button = choice(() => goTo(place));
    button.textContent = t(place.name);
    spots.append(button);
  }

  const lift = document.createElement("div");
  lift.className = "k-lift";
  /** The ones being held, the last to be pressed at the end: a thumb goes down
   *  on one before it has quite left the other. */
  let holding: Array<number> = [];
  for (const [label, name, direction] of [
    ["▲", "Up", 1],
    ["▼", "Down", -1],
  ] as const) {
    const button = document.createElement("button");
    button.className = "ui-interactive";
    button.textContent = label;
    button.setAttribute("aria-label", t(name));
    // Held, not tapped: it climbs for as long as the thumb is on it.
    const release = (): void => {
      button.classList.remove("held");
      holding = holding.filter(d => d !== direction);
      setLift(holding[holding.length - 1] ?? 0);
    };
    button.addEventListener("pointerdown", e => {
      e.stopPropagation();
      button.setPointerCapture(e.pointerId);
      button.classList.add("held");
      holding.push(direction);
      setLift(direction);
    });
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    // Hidden with a thumb still on it, by getting into the kart, there is no
    // other word that it has been let go of.
    button.addEventListener("lostpointercapture", release);
    lift.appendChild(button);
  }

  // Only there in the kart, in place of those two.
  const brake = document.createElement("button");
  brake.className = "k-brake ui-interactive";
  brake.innerHTML = HANDBRAKE;
  brake.setAttribute("aria-label", t("Handbrake"));
  const letGo = (): void => {
    brake.classList.remove("held");
    setBrake(false);
  };
  brake.addEventListener("pointerdown", e => {
    e.stopPropagation();
    brake.setPointerCapture(e.pointerId);
    brake.classList.add("held");
    setBrake(true);
  });
  brake.addEventListener("pointerup", letGo);
  brake.addEventListener("pointercancel", letGo);
  brake.addEventListener("lostpointercapture", letGo);

  // The licence of the map data asks for this, in sight, wherever it is used.
  const credit = document.createElement("div");
  credit.className = "k-credit";
  credit.textContent = "Map data © OpenStreetMap contributors";

  root.append(places, toggle, lift, brake, credit);
  if (amongOthers()) {
    root.classList.add("k-among");
    root.append(homeLink());
  }
  host.appendChild(root);
  show(false);
  return root;
}
