import {CAR_CONTROLS} from "../config";
import {t} from "../core/words";

// What a go-kart or a rally car is driven with, in place of the stick: across for the left
// thumb, which is the steering wheel and nothing else, and two pedals for the
// right. On the stick one thumb had both, and could not turn hard without
// coming off the gas, or brake without turning a bit.
//
// The groove is only there to be seen. A thumb anywhere in that corner steers,
// from wherever it came down; and one that is on a pedal can slide to the other.

const {travel, wide, still, steers, eases, reverse} = CAR_CONTROLS;

/** Pixels between the thumb and the edge of the glass, hard over. */
const EDGE = 8;

const CSS = `
.k-steer, .k-pedals { position: absolute; bottom: 0; pointer-events: auto;
  touch-action: none; user-select: none; -webkit-user-select: none;
  -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent;
  color: #fff; font: 800 17px/1 system-ui, -apple-system, sans-serif;
  text-shadow: 0 1px 4px rgba(0,20,40,0.6); }
.k-steer[hidden], .k-pedals[hidden] { display: none; }
.k-steer { left: 0; width: min(46%, 440px); height: min(52%, 340px); }
.k-steer div { position: absolute; box-sizing: border-box; height: 84px;
  left: max(16px, env(safe-area-inset-left));
  bottom: max(40px, calc(env(safe-area-inset-bottom) + 20px));
  width: min(${wide}px, calc(100% - 20px)); border-radius: 42px;
  border: 3px solid rgba(255,255,255,0.5); background: rgba(20,40,60,0.42); }
.k-steer svg { position: absolute; top: 24px; width: 30px; height: 30px;
  opacity: 0.8; }
.k-steer svg:first-child { left: 12px; }
.k-steer svg:nth-child(2) { right: 12px; transform: scaleX(-1); }
.k-steer b { position: absolute; left: 50%; top: 50%; width: 66px;
  height: 66px; margin: -33px 0 0 -33px; border-radius: 50%;
  background: rgba(255,255,255,0.92); box-shadow: 0 4px 14px rgba(0,0,0,0.3); }
.k-pedals { right: 0; display: flex; align-items: flex-end; gap: 10px;
  padding: 14px max(14px, env(safe-area-inset-right))
    max(28px, env(safe-area-inset-bottom)) 14px; }
.k-pedals span { box-sizing: border-box; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 9px; text-align: center;
  border: 3px solid rgba(255,255,255,0.55); border-radius: 24px;
  transform-origin: bottom; }
.k-pedals svg { width: 34px; height: 34px; }
.k-pedals .stop { width: 78px; height: 104px; font-size: 15px;
  background: rgba(190,52,34,0.6); }
.k-pedals .stop.back { background: rgba(214,140,20,0.72); }
.k-pedals .go { width: 88px; height: 132px; background: rgba(28,140,74,0.6); }
.k-pedals .held { transform: scaleY(0.93); border-color: #fff; }
.k-pedals .stop.held { background: rgb(224,62,40); }
.k-pedals .stop.back.held { background: rgb(240,160,24); }
.k-pedals .go.held { background: rgb(32,172,88); }
.k-hud.k-wheeled .k-brake { width: 76px; height: 76px;
  right: max(20px, calc(env(safe-area-inset-right) + 6px));
  bottom: calc(max(28px, env(safe-area-inset-bottom)) + 148px); }
.k-hud.k-wheeled .k-brake svg { width: 40px; height: 40px; }
/* How fast to go is over all of that, or on a phone on its side, beside it. */
.k-wheeled ~ .k-speed {
  bottom: calc(max(28px, env(safe-area-inset-bottom)) + 238px); }
@media (max-height: 520px) {
  .k-steer div { width: min(240px, calc(100% - 20px)); }
  .k-wheeled ~ .k-speed { bottom: max(28px, env(safe-area-inset-bottom));
    right: calc(max(14px, env(safe-area-inset-right)) + 190px); }
}
`;

const stroke = (d: string): string =>
  `<svg viewBox="0 0 40 40" fill="none" stroke="currentColor"
  stroke-width="5" stroke-linecap="round" stroke-linejoin="round"
  aria-hidden="true"><path d="${d}"/></svg>`;
const LEFT = stroke("M25 8L13 20l12 12");
const UP = stroke("M20 34V7M8 19L20 7l12 12");
const DOWN = stroke("M20 6v27M8 21l12 12 12-12");
const STOP = stroke("M12 8v24M28 8v24");

type Pedal = "go" | "stop";

const clamp = (v: number): number => Math.max(-1, Math.min(1, v));

export class CarControls {
  /** The gas is more than nothing, from -1 to 1. */
  pedals = 0;
  /** How far over the thumb is, right being more than nothing, from -1 to 1;
   *  and how fast they are going, metres a second. */
  private across = 0;
  private speed = 0;
  private steers: (typeof steers)["car" | "kart"] = steers.car;

  private readonly steer = document.createElement("div");
  private readonly groove = document.createElement("div");
  private readonly knob = document.createElement("b");
  private readonly feet = document.createElement("div");
  private readonly go = document.createElement("span");
  private readonly stop = document.createElement("span");
  /** The thumb that steers, and where it is straight ahead for it. */
  private thumb: number | null = null;
  private middle = 0;
  /** Which pedal each finger over there is on. */
  private readonly on = new Map<number, Pedal>();
  private backs: boolean | null = null;

  constructor(private readonly hud: HTMLElement) {
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);
    const {steer, groove, knob, feet, go, stop} = this;
    steer.className = "k-steer ui-interactive";
    steer.setAttribute("role", "group");
    steer.setAttribute("aria-label", t("Steering"));
    groove.innerHTML = LEFT + LEFT;
    groove.append(knob);
    steer.append(groove);
    feet.className = "k-pedals ui-interactive";
    go.className = "go";
    go.innerHTML = UP;
    go.append(t("Go"));
    stop.className = "stop";
    feet.append(stop, go);
    steer.hidden = feet.hidden = true;
    // Under everything else there is to press, as they are bigger than they
    // look.
    hud.before(steer, feet);

    steer.addEventListener("pointerdown", e => {
      this.take(steer, e);
      if (this.thumb === null) {
        this.thumb = e.pointerId;
        this.middle = e.clientX;
      }
    });
    steer.addEventListener("pointermove", e => {
      if (e.pointerId === this.thumb) {
        this.follow(e.clientX);
      }
    });
    feet.addEventListener("pointerdown", e => {
      this.take(feet, e);
      this.press(e);
    });
    feet.addEventListener("pointermove", e => {
      if (this.on.has(e.pointerId)) {
        this.press(e);
      }
    });
    // The last is all that is heard if they are put away under a thumb.
    for (const kind of [
      "pointerup",
      "pointercancel",
      "lostpointercapture",
    ] as const) {
      steer.addEventListener(kind, e => {
        if (e.pointerId === this.thumb) {
          this.thumb = null;
          this.across = 0;
        }
      });
      feet.addEventListener(kind, e => {
        this.on.delete(e.pointerId);
        this.pressed();
      });
    }
  }

  private take(what: HTMLElement, e: PointerEvent): void {
    e.stopPropagation();
    e.preventDefault();
    what.setPointerCapture(e.pointerId);
  }

  /** How far round the wheel is, right being more than nothing. */
  get turn(): number {
    const {across, speed} = this;
    const {bends, most} = this.steers;
    const much = Math.max(0, (Math.abs(across) - still) / (1 - still));
    const share = (speed - eases.from) / (eases.to - eases.from);
    const fast = Math.max(0, Math.min(1, share));
    const at = (of: {slow: number; fast: number}): number =>
      of.slow + (of.fast - of.slow) * fast;
    return Math.sign(across) * much ** at(bends) * at(most);
  }

  /** How far the thumb goes each way, which may be further than the knob. From
   *  the middle of the groove it has to fit on the glass. */
  private get reach(): number {
    const {left, width} = this.groove.getBoundingClientRect();
    return Math.min(travel, left + width / 2 - EDGE);
  }

  private follow(x: number): void {
    const {reach} = this;
    const far = x - this.middle;
    // Past the end it takes the middle along, so that coming back turns back.
    if (Math.abs(far) > reach) {
      this.middle = x - Math.sign(far) * reach;
    }
    this.across = clamp(far / reach);
  }

  private press(e: PointerEvent): void {
    const a = this.stop.getBoundingClientRect();
    const b = this.go.getBoundingClientRect();
    const between = (a.right + b.left) / 2;
    this.on.set(e.pointerId, e.clientX < between ? "stop" : "go");
    this.pressed();
  }

  /** With a finger on each, it is the brake that is meant. */
  private pressed(): void {
    const all = [...this.on.values()];
    this.pedals = all.includes("stop") ? -1 : all.length ? 1 : 0;
  }

  /** Every frame: what it is that they are in, if they are wanted, how fast the car goes forwards,
   *  metres a second, and what the keys are at, which are shown here too. */
  update(
    what: keyof typeof steers | null,
    speed: number,
    keys: {x: number; y: number},
  ): void {
    const wanted = what !== null;
    const {steer, feet, go, stop, knob} = this;
    if (steer.hidden === wanted) {
      steer.hidden = feet.hidden = !wanted;
      this.hud.classList.toggle("k-wheeled", wanted);
      this.thumb = null;
      this.on.clear();
      this.across = this.pedals = 0;
    }
    this.speed = Math.abs(speed);
    if (!wanted) {
      return;
    }
    this.steers = steers[what];
    // Not at one speed both ways, or it would flicker at that.
    const backs = speed < (this.backs ? reverse.over : reverse.under);
    if (backs !== this.backs) {
      this.backs = backs;
      stop.classList.toggle("back", backs);
      stop.innerHTML = backs ? DOWN : STOP;
      stop.append(t(backs ? "Reverse" : "Brake"));
    }
    const pedals = clamp(this.pedals - keys.y);
    const room = (this.groove.clientWidth - 66) / 2 - 4;
    knob.style.transform = `translateX(${clamp(this.across + keys.x) * room}px)`;
    go.classList.toggle("held", pedals > 0);
    stop.classList.toggle("held", pedals < 0);
  }
}
