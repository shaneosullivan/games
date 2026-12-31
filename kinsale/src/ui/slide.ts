import {t} from "../core/words";

// Something to slide up and down with a thumb, and that stays where it is
// left: the glass and the tap in Sam's Bar, and how fast to go on a bicycle.

const CSS = `
.k-slide { position: absolute; width: 68px; height: min(44%, 330px);
  bottom: max(9%, calc(env(safe-area-inset-bottom) + 44px));
  border-radius: 34px; pointer-events: auto; touch-action: none;
  background: rgba(20,12,8,0.6); box-shadow: 0 0 0 2px rgba(255,255,255,0.55);
  cursor: grab; outline-offset: 5px; color: #fff;
  font: 700 18px/1.25 system-ui, -apple-system, sans-serif;
  user-select: none; -webkit-user-select: none; }
.k-slide[hidden] { display: none; }
.k-slide.left { left: max(12px, env(safe-area-inset-left)); }
.k-slide.right { right: max(12px, env(safe-area-inset-right)); }
.k-slide b { position: absolute; left: 5px; width: 58px; height: 58px;
  margin-top: -29px; border-radius: 50%; background: #fff; display: grid;
  place-items: center; box-shadow: 0 3px 12px rgba(0,0,0,0.45); }
.k-slide b svg { width: 38px; height: 38px; fill: none; stroke: #20130a;
  stroke-width: 3; stroke-linejoin: round; stroke-linecap: round; }
.k-slide span { position: absolute; left: -20px; right: -20px; top: 100%;
  margin-top: 8px; text-align: center; font-size: 16px;
  text-shadow: 0 1px 5px #000; }
.k-slide em { position: absolute; left: 12px; right: 12px; top: 50%;
  height: 3px; margin-top: -1px; border-radius: 2px; background: #ffd23a; }
.k-slide em::after { content: "45°"; position: absolute; top: -10px;
  font: 700 14px/22px system-ui, sans-serif; color: #ffd23a;
  text-shadow: 0 1px 4px #000; }
.k-slide.left em::after { left: 62px; }
`;
let styled = false;

/** Something to slide from the top of its groove, 0, to the bottom, 1. */
export class Slide {
  value = 0;
  readonly root = document.createElement("div");
  private readonly knob = document.createElement("b");
  private finger: number | null = null;

  constructor(
    host: HTMLElement,
    side: "left" | "right",
    name: string,
    art: string,
    says: (value: number) => string,
    /** What the far end of it is called, for whoever is told and not shown. */
    private readonly most = 100,
    /** Told when it is a finger that has moved it. */
    private readonly moved: (value: number) => void = () => {},
  ) {
    if (!styled) {
      styled = true;
      const style = document.createElement("style");
      style.textContent = CSS;
      document.head.appendChild(style);
    }
    const {root, knob} = this;
    root.className = `k-slide ${side}`;
    root.tabIndex = 0;
    root.setAttribute("role", "slider");
    root.setAttribute("aria-orientation", "vertical");
    root.setAttribute("aria-label", t(name));
    root.setAttribute("aria-valuemin", "0");
    root.setAttribute("aria-valuemax", `${this.most}`);
    knob.innerHTML = art;
    const label = document.createElement("span");
    label.textContent = t(name);
    root.append(knob, label);
    host.appendChild(root);
    this.says = says;
    root.addEventListener("pointerdown", e => {
      e.stopPropagation();
      e.preventDefault();
      this.finger = e.pointerId;
      root.setPointerCapture(e.pointerId);
      this.follow(e);
    });
    root.addEventListener("pointermove", e => {
      if (e.pointerId === this.finger) {
        this.follow(e);
      }
    });
    for (const kind of ["pointerup", "pointercancel"] as const) {
      root.addEventListener(kind, e => {
        if (e.pointerId === this.finger) {
          this.finger = null;
        }
      });
    }
    this.set(0);
  }
  private readonly says: (value: number) => string;

  private follow(e: PointerEvent): void {
    const {top, height} = this.root.getBoundingClientRect();
    this.set((e.clientY - top - 34) / Math.max(1, height - 68));
    this.moved(this.value);
  }

  /** There is a finger on it. */
  get taken(): boolean {
    return this.finger !== null;
  }

  set(to: number): void {
    this.value = Math.min(1, Math.max(0, to));
    this.knob.style.top = `calc(34px + ${this.value} * (100% - 68px))`;
    this.root.setAttribute(
      "aria-valuenow",
      `${Math.round(this.value * this.most)}`,
    );
    this.root.setAttribute("aria-valuetext", this.says(this.value));
  }

  letGo(): void {
    this.finger = null;
  }
}
