import {FIT} from "../config";

// Where the page is on the screen, as far as it can tell: for the debug card
// (ui/debug.ts), when there is a strip along an edge that the game should fill.
//
// Which side of the page's edge a strip is on says whose it is. Nothing here
// can be sure of that, as an iPhone that puts the whole page too far down does
// not say so: that is what the edges (ui/edges.ts) are for. But a finger is
// given both on the page and on the screen, and the two may not agree.

type Edges = [top: number, right: number, bottom: number, left: number];

interface Reading {
  at: number;
  why: string;
  says: string;
}

/** Enough for a phone to be turned a few times over. */
const KEPT = 24;
const MODES = ["fullscreen", "standalone", "minimal-ui", "browser"];
const TALLS = ["100%", "100vh", "100svh", "100lvh", "100dvh"];

const round = (n: number): number => Math.round(n * 10) / 10;
const by = (w: number, h: number): string => `${round(w)}x${round(h)}`;

const boxOf = (of: Element): string => {
  const {left, top, width, height} = of.getBoundingClientRect();
  return `${by(width, height)} at ${round(left)},${round(top)}`;
};

const meta = (name: string): string =>
  document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content ??
  "none";

const wayUp = (): string => {
  const {orientation} = window as {orientation?: number};
  const {type, angle} = screen.orientation ?? {};
  return `${type ?? "?"} ${angle ?? "?"}, window ${orientation ?? "?"}`;
};

export class ScreenLog {
  private readonly ruler = document.createElement("div");
  private readonly readings: Array<Reading> = [];
  private touched = "none yet";
  /** Told whenever something has changed. */
  onChange: () => void = () => {};

  constructor(private readonly app: HTMLElement) {
    this.ruler.style.cssText =
      "position:fixed;top:0;left:0;width:0;visibility:hidden;" +
      "pointer-events:none;padding:env(safe-area-inset-top) " +
      "env(safe-area-inset-right) env(safe-area-inset-bottom) " +
      "env(safe-area-inset-left)";
    document.body.append(this.ruler);
    const on = (to: EventTarget | null, kind: string, why = kind): void =>
      to?.addEventListener(kind, () => this.read(why));
    on(window, "resize");
    on(window, "orientationchange");
    on(window, "pageshow");
    on(document, "visibilitychange");
    on(window.visualViewport, "resize", "visual resize");
    on(window.visualViewport, "scroll", "visual scroll");
    // It is not always told: see core/fitted.ts.
    window.setInterval(() => this.read("no event"), FIT.every);
    window.addEventListener(
      "pointerdown",
      e => {
        this.touched =
          `page ${round(e.clientX)},${round(e.clientY)}; ` +
          `screen ${round(e.screenX)},${round(e.screenY)}; ` +
          `apart ${round(e.screenX - e.clientX)},${round(e.screenY - e.clientY)}` +
          ` (${wayUp()})`;
      },
      {capture: true, passive: true},
    );
    this.read("start");
  }

  private insets(): Edges {
    const s = getComputedStyle(this.ruler);
    return [
      parseFloat(s.paddingTop),
      parseFloat(s.paddingRight),
      parseFloat(s.paddingBottom),
      parseFloat(s.paddingLeft),
    ];
  }

  /** The few that matter most, short enough to go on the glass. */
  get short(): string {
    const {app} = this;
    const seen = window.visualViewport;
    return [
      wayUp(),
      `inner ${by(innerWidth, innerHeight)}`,
      `game ${by(app.clientWidth, app.clientHeight)}`,
      `visual ${seen ? `${by(seen.width, seen.height)} at ${round(seen.offsetLeft)},${round(seen.offsetTop)}` : "?"}`,
      `screen ${by(screen.width, screen.height)}`,
      `window at ${window.screenX},${window.screenY}`,
      `scrolled ${round(scrollX)},${round(scrollY)}`,
      `safe ${this.insets().map(round).join(" ")}`,
    ].join("; ");
  }

  private read(why: string): void {
    const says = this.short;
    if (says === this.readings[this.readings.length - 1]?.says) {
      return;
    }
    this.readings.push({at: performance.now(), why, says});
    if (this.readings.length > KEPT) {
      // The first is how it was opened, which is worth keeping.
      this.readings.splice(1, 1);
    }
    this.onChange();
  }

  /** How tall each of these comes out. */
  private talls(): string {
    const stick = document.createElement("div");
    stick.style.cssText =
      "position:fixed;top:0;left:0;width:0;visibility:hidden";
    document.body.append(stick);
    const all = TALLS.map(tall => {
      stick.style.height = "";
      stick.style.height = tall;
      return `${tall} ${stick.style.height ? round(stick.getBoundingClientRect().height) : "?"}`;
    });
    stick.remove();
    return all.join(", ");
  }

  report(): Array<string> {
    this.read("asked");
    const {documentElement: page, body} = document;
    const {standalone} = navigator as {standalone?: boolean};
    const modes = MODES.filter(m => matchMedia(`(display-mode: ${m})`).matches);
    const forced = [page, body, this.app]
      .map(({style}) => `${style.width || "-"} ${style.height || "-"}`)
      .join(", ");
    return [
      `Screen and page:`,
      `  Installed: ${standalone ?? "not said"}, shown as ${modes.join(" ") || "?"}, at ${location.host}`,
      `  Clock bar: ${meta("apple-mobile-web-app-status-bar-style")} (as the page has it now, and not as it was when it was added)`,
      `  Viewport: ${meta("viewport")}`,
      `  Page last changed: ${document.lastModified}`,
      `  Now: ${this.short}`,
      `  Outer ${by(outerWidth, outerHeight)}, room on screen ${by(screen.availWidth, screen.availHeight)}`,
      `  Page inside ${by(page.clientWidth, page.clientHeight)}, html ${boxOf(page)}, body ${boxOf(body)}, game ${boxOf(this.app)}`,
      `  Canvas ${[...this.app.children]
        .filter(c => c instanceof HTMLCanvasElement)
        .map(boxOf)
        .join(", ")}`,
      `  Strip against the blur: ${[...document.querySelectorAll("#no-blur")]
        .map(boxOf)
        .join(", ")}`,
      `  Heights: ${this.talls()}`,
      `  Sizes put right by hand (html, body, game): ${forced}`,
      `  Last touch: ${this.touched}`,
      `  Changes:`,
      ...this.readings.map(
        r => `    ${(r.at / 1000).toFixed(1)}s, ${r.why}: ${r.says}`,
      ),
    ];
  }
}
