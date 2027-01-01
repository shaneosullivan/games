import chofterUrl from "../assets/chofter.png";
import {
  DYES,
  type PatternId,
  PATTERNS,
  type StationId,
  STATIONS,
} from "../config";
import {name as call, write, written} from "../core/words";
import {WEAR, type WearId} from "../dog/wear";
import {type ToolId, TOOLS, TRAY} from "../tools";
import {css, dyeCan, ownCan, patternCan, TOOL_ICONS, wearIcon} from "./icons";

export interface PanelEvents {
  station(id: StationId): void;
  tool(id: ToolId): void;
  dye(hex: number, pattern: PatternId | null): void;
  /** The can of whatever colour the dog was to begin with. */
  own(): void;
  size(i: number): void;
  wear(id: WearId): void;
  /** Dragged off the board, and still held. */
  carry(id: WearId, event: PointerEvent): void;
  swatch(hex: number): void;
}

/** What the panel has to show, which the game keeps. */
export interface Showing {
  station: StationId;
  tool: ToolId;
  hex: number;
  /** The colour of the dog itself, and whether that is what is picked. */
  own: number;
  owned: boolean;
  pattern: PatternId | null;
  size: number;
  wearing: (id: WearId) => boolean;
  /** Whether there is something on for a swatch to colour in. */
  dressed: boolean;
}

const TABS: Record<StationId, {name: string; icon: string}> = {
  bath: {name: "Bath", icon: TOOL_ICONS.shower},
  dry: {name: "Dry & brush", icon: TOOL_ICONS.dryer},
  cut: {name: "Dye & cut", icon: TOOL_ICONS.scissors},
  dress: {name: "Dress up", icon: wearIcon("bow", 0xff69b4)},
};

export function button(
  className: string,
  label: string,
  inside: string,
  press: (event: MouseEvent) => void,
  /** What goes where there is a `{}` in the label. */
  of = "",
): HTMLButtonElement {
  const b = document.createElement("button");
  b.className = className;
  call(b, label, of);
  b.innerHTML = inside;
  b.addEventListener("click", press);
  return b;
}

/** The Chofter mark, and the way back to all of the games: the same picture in
 *  the same place as in the others. */
export function gamesLink(): HTMLAnchorElement {
  const link = document.createElement("a");
  link.className = "games";
  link.href = "/";
  call(link, "All the Chofter games");
  link.innerHTML = `<img alt="" draggable="false" src="${chofterUrl}" />`;
  return link;
}

/** One with writing on instead of a picture. */
export function wordButton(
  className: string,
  words: string,
  press: () => void,
  label = words,
): HTMLButtonElement {
  const b = button(className, label, "", press);
  write(b, words);
  return b;
}

/** The purple board of tools, with a tab for each station. */
export class Panel {
  readonly root = document.createElement("div");
  private readonly tray = document.createElement("div");
  private readonly tabs = {} as Record<StationId, HTMLButtonElement>;
  private shown: StationId | null = null;
  /** Lights up whatever is picked, for the tray that is out. */
  private marks: Array<(s: Showing) => void> = [];

  constructor(private readonly on: PanelEvents) {
    this.root.className = "panel hidden";
    this.tray.className = "tray";
    const tabs = document.createElement("div");
    tabs.className = "tabs";
    for (const id of STATIONS) {
      const {name, icon} = TABS[id];
      const tab = button("tab", name, `${icon}${written("b", name)}`, () =>
        on.station(id),
      );
      this.tabs[id] = tab;
      tabs.append(tab);
    }
    this.root.append(this.tray, tabs);
  }

  show(s: Showing): void {
    if (this.shown !== s.station) {
      this.shown = s.station;
      this.fill(s.station);
      this.tray.scrollTop = 0;
    }
    for (const id of STATIONS) {
      this.tabs[id].classList.toggle("on", id === s.station);
    }
    this.marks.forEach(mark => mark(s));
  }

  /** A tap puts it on; pulling it off the board carries it. Up and down is
   *  for scrolling, where the board is beside the dog. */
  private drags(b: HTMLButtonElement, id: WearId): void {
    let from: {x: number; y: number} | null = null;
    b.addEventListener("pointerdown", event => {
      from = {x: event.clientX, y: event.clientY};
    });
    const move = (event: PointerEvent): void => {
      if (!from) {
        return;
      }
      const [dx, dy] = [event.clientX - from.x, event.clientY - from.y];
      const upright = window.innerHeight > window.innerWidth;
      const off = upright ? -dy : dx;
      const other = upright ? Math.abs(dx) : Math.abs(dy);
      if (off > 12 && off > other) {
        from = null;
        this.on.carry(id, event);
      }
    };
    // Kept hold of, because a quick pull is off the button before it is far
    // enough to count.
    b.addEventListener("pointerdown", event =>
      b.setPointerCapture(event.pointerId),
    );
    b.addEventListener("pointermove", move);
    b.addEventListener("pointerup", () => (from = null));
    b.addEventListener("pointercancel", () => (from = null));
  }

  private row(className: string): HTMLDivElement {
    const row = document.createElement("div");
    row.className = className;
    this.tray.append(row);
    return row;
  }

  private fill(station: StationId): void {
    this.tray.replaceChildren();
    this.marks = [];
    const {on} = this;
    const big = this.row("tools");
    for (const id of TRAY[station]) {
      const b = button("tool", TOOLS[id].name, TOOL_ICONS[id as "hand"], () =>
        on.tool(id),
      );
      big.append(b);
      this.marks.push(s => b.classList.toggle("on", s.tool === id));
    }
    if (station === "dress") {
      const things = this.row("things");
      for (const {id, name, hex} of WEAR) {
        const b = button("thing", name, wearIcon(id, hex), () => on.wear(id));
        this.drags(b, id);
        things.append(b);
        this.marks.push(s => b.classList.toggle("on", s.wearing(id)));
      }
      const swatches = this.row("swatches");
      for (const {name, hex} of DYES) {
        const b = button("swatch", name, "", () => on.swatch(hex));
        b.style.background = css(hex);
        swatches.append(b);
      }
      this.marks.push(s => swatches.classList.toggle("off", !s.dressed));
      return;
    }
    if (station === "cut") {
      const cans = this.row("cans");
      const own = button("can", "Its own colour", "", () => on.own());
      cans.append(own);
      let dog = -1;
      this.marks.push(s => {
        own.classList.toggle("on", s.tool === "dye" && !s.pattern && s.owned);
        if (dog !== s.own) {
          dog = s.own;
          own.innerHTML = ownCan(s.own);
        }
      });
      for (const {name, hex} of DYES) {
        const b = button(
          "can",
          "{} dye",
          dyeCan(hex),
          () => on.dye(hex, null),
          name,
        );
        cans.append(b);
        this.marks.push(s =>
          b.classList.toggle(
            "on",
            s.tool === "dye" && !s.pattern && !s.owned && s.hex === hex,
          ),
        );
      }
      for (const {id, name} of PATTERNS) {
        const b = button("can", "{} dye", "", () => on.dye(-1, id), name);
        cans.append(b);
        let was = -1;
        this.marks.push(s => {
          b.classList.toggle("on", s.tool === "dye" && s.pattern === id);
          // It sprays whatever colour was picked last, so it is that colour.
          if (was !== s.hex) {
            was = s.hex;
            b.innerHTML = patternCan(id, s.hex);
          }
        });
      }
    }
    const sizes = this.row("sizes");
    ["Small", "Middling", "Big"].forEach((name, i) => {
      const b = button("size", name, "<i></i>", () => on.size(i));
      sizes.append(b);
      this.marks.push(s => b.classList.toggle("on", s.size === i));
    });
  }
}
