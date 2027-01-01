import {FLY, MINI_MAP} from "../config";
import {t} from "../core/words";
import {
  AREA_KINDS,
  BUILDING_KINDS,
  MapData,
  Shapes,
  heightAt,
} from "../world/mapData";

// The button with a map on it, and the little map of all of Kinsale that it
// shows and hides, with a red dot for where they are. The map is drawn from
// the same file as the town is, the first time it is asked for. The dot is on
// a sheet of its own over it, so that only that is drawn again as they move.
// Tapped twice, it takes them to wherever that was.

/** A sheet of paper that has been folded in three. */
const ICON = `<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"
  fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">
  <path d="M3 6.500 9 4l6 2.500L21 4v13.500L15 20l-6-2.500L3 20ZM9 4v13.500M15
  6.500V20"/></svg>`;

const CSS = `
.k-hud .k-map-button { position: absolute; display: grid; place-items: center;
  top: calc(env(safe-area-inset-top) + 12px);
  left: calc(max(12px, env(safe-area-inset-left)) + var(--home) + 62px);
  width: 52px; height: 52px; padding: 0; }
.k-hud .k-map-button[aria-pressed="true"] { background: #fff; color: #1f5c86; }
.k-map { position: absolute; pointer-events: auto; touch-action: none;
  overflow: hidden;
  top: calc(calc(env(safe-area-inset-top) + 12px) + 62px);
  left: max(12px, env(safe-area-inset-left)); box-sizing: content-box;
  height: min(${MINI_MAP.tall}px, ${MINI_MAP.share * 100}vh);
  border: 3px solid rgba(255,255,255,0.9); border-radius: 16px;
  box-shadow: 0 4px 18px rgba(0,20,40,0.35); transform-origin: 130px -36px;
  transition: transform 260ms cubic-bezier(0.2,0.9,0.3,1), opacity 180ms,
    visibility 0s; }
.k-map canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
/* The names of the places come out over the same corner. */
.k-map.shut, .k-choosing .k-map { opacity: 0; visibility: hidden;
  transform: scale(0.2); transition: transform 200ms ease-in,
    opacity 160ms ease-in, visibility 0s 200ms; }
/* A phone on its side: below the buttons it would be on the stick. */
@media (max-height: 480px) {
  .k-map { top: calc(env(safe-area-inset-top) + 12px);
    left: calc(max(12px, env(safe-area-inset-left)) + var(--home) + 126px);
    transform-origin: -26px 26px; }
  .k-places { padding-left: calc(max(12px, env(safe-area-inset-left)) + 124px +
    var(--home)) !important; }
}
@media (prefers-reduced-motion: reduce) {
  .k-hud .k-map { transition: none; }
}
`;

/** Points to a pixel, on the sharpest screen it is likely to be seen on. */
const SHARP = 2;

export class MiniMap {
  private readonly frame = document.createElement("div");
  private readonly paper = document.createElement("canvas");
  private readonly over = document.createElement("canvas");
  private open = false;
  private drawn = false;
  /** Where they were, metres, and where the tail ends, from the dot, pixels. */
  private x = NaN;
  private z = NaN;
  private tailX = 0;
  private tailY = 0;
  /** What was last drawn, so as not to draw the same again. */
  private last = "";
  /** Where the map was last tapped, and when. */
  private tapped: {x: number; y: number; t: number} | null = null;
  /** Whoever else is about, for a dot each: see src/together. */
  others: ReadonlyArray<{
    x: number;
    z: number;
    colour: string;
    name: string;
  }> = [];
  /** Told where on the map they tapped twice, metres. */
  onPick: (x: number, z: number) => void = () => {};

  constructor(
    hud: HTMLElement,
    private readonly map: MapData,
  ) {
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.append(style);

    const button = document.createElement("button");
    button.type = "button";
    button.className = "k-map-button ui-interactive";
    button.innerHTML = ICON;
    button.setAttribute("aria-label", t("Map"));
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("pointerdown", e => {
      e.stopPropagation();
      this.open = !this.open;
      if (this.open && !this.drawn) {
        this.drawn = true;
        this.draw();
      }
      this.frame.classList.toggle("shut", !this.open);
      button.setAttribute("aria-pressed", String(this.open));
    });

    const {width, height} = map.ground;
    this.frame.className = "k-map shut ui-interactive";
    this.frame.addEventListener("pointerdown", e => {
      // Or it would be to look round, or a tap on what is behind the map.
      e.stopPropagation();
      e.preventDefault();
      this.tap(e);
    });
    this.frame.style.aspectRatio = `${width - 1} / ${height - 1}`;
    for (const sheet of [this.paper, this.over]) {
      sheet.height = MINI_MAP.tall * SHARP;
      sheet.width = Math.round((sheet.height * (width - 1)) / (height - 1));
      this.frame.append(sheet);
    }
    hud.append(button, this.frame);
  }

  private tap(e: PointerEvent): void {
    const {tapped: was} = this;
    const twice =
      was !== null &&
      e.timeStamp - was.t < FLY.doubleTapMs &&
      Math.hypot(e.clientX - was.x, e.clientY - was.y) < FLY.doubleTapPixels;
    this.tapped = twice ? null : {x: e.clientX, y: e.clientY, t: e.timeStamp};
    if (twice) {
      const {
        left,
        top,
        width: wide,
        height: tall,
      } = this.paper.getBoundingClientRect();
      const {x0, z0, width, height, cell} = this.map.ground;
      this.onPick(
        x0 + ((e.clientX - left) / wide) * (width - 1) * cell,
        z0 + ((e.clientY - top) / tall) * (height - 1) * cell,
      );
    }
  }

  /** Once a frame, open or not: the tail has to know which way they came. */
  update(at: {x: number; z: number}, dt: number): void {
    const M = MINI_MAP;
    const dx = at.x - this.x;
    const dz = at.z - this.z;
    this.x = at.x;
    this.z = at.z;
    if (!this.open || dt <= 0) {
      this.tailX = this.tailY = 0;
      return;
    }
    const gone = Math.sqrt(dx * dx + dz * dz);
    const speed = gone / dt;
    let wantX = 0;
    let wantY = 0;
    if (gone > M.jump) {
      this.tailX = this.tailY = 0;
    } else if (speed > M.still) {
      const {least, each, most} = M.tail;
      const long = Math.min(most, least + speed * each);
      wantX = (-dx / gone) * long;
      wantY = (-dz / gone) * long;
    }
    const share = 1 - Math.exp(-M.swings * dt);
    this.tailX += (wantX - this.tailX) * share;
    this.tailY += (wantY - this.tailY) * share;
    this.dot(wantX, wantY);
  }

  private dot(wayX: number, wayY: number): void {
    const M = MINI_MAP;
    const {x0, z0, width, height, cell} = this.map.ground;
    const c = this.over.getContext("2d");
    if (!c) {
      return;
    }
    // As big on the glass however small the map has had to be.
    const k = this.over.height / (this.frame.clientHeight || M.tall);
    const over = (at: number): number =>
      ((at - x0) / ((width - 1) * cell)) * this.over.width;
    const down = (at: number): number =>
      ((at - z0) / ((height - 1) * cell)) * this.over.height;
    const [x, y] = [over(this.x), down(this.z)];
    const others = this.others.map(one => ({
      x: over(one.x),
      y: down(one.z),
      colour: one.colour,
      name: one.name,
    }));
    const [tx, ty] = [this.tailX * k, this.tailY * k];
    const now = [x, y, tx, ty, ...others.flatMap(one => [one.x, one.y])]
      .map(n => n.toFixed(1))
      .concat(others.map(one => one.name))
      .join();
    if (now === this.last) {
      return;
    }
    this.last = now;
    c.clearRect(0, 0, this.over.width, this.over.height);
    const r = M.dot * k;
    const spot = (x: number, y: number, colour: string): void => {
      c.fillStyle = colour;
      c.strokeStyle = "#ffffff";
      c.lineWidth = 1.5 * k;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    };
    // Under their own, which is the one that they look for.
    others.forEach(one => {
      spot(one.x, one.y, one.colour);
      // Who it is, on whichever side there is room.
      c.font = `700 ${M.letters * k}px system-ui, sans-serif`;
      c.textBaseline = "middle";
      const left = one.x > this.over.width / 2;
      c.textAlign = left ? "right" : "left";
      const at = one.x + (left ? -1 : 1) * (r + 3 * k);
      c.lineWidth = 3 * k;
      c.lineJoin = "round";
      c.strokeStyle = "rgba(255,255,255,0.9)";
      c.strokeText(one.name, at, one.y);
      c.fillStyle = one.colour;
      c.fillText(one.name, at, one.y);
    });
    const long = Math.sqrt(tx * tx + ty * ty);
    if (long > r) {
      // From each side of the dot to a point, and bent the way they turned.
      const [nx, ny] = [(-ty / long) * r * 0.85, (tx / long) * r * 0.85];
      const bendX = (tx + wayX * k) / 4;
      const bendY = (ty + wayY * k) / 4;
      const fade = c.createLinearGradient(x, y, x + tx, y + ty);
      fade.addColorStop(0, M.red);
      fade.addColorStop(0.45, `${M.red}b0`);
      fade.addColorStop(1, `${M.red}00`);
      c.fillStyle = fade;
      c.beginPath();
      c.moveTo(x + nx, y + ny);
      c.quadraticCurveTo(
        x + bendX + nx * 0.6,
        y + bendY + ny * 0.6,
        x + tx,
        y + ty,
      );
      c.quadraticCurveTo(
        x + bendX - nx * 0.6,
        y + bendY - ny * 0.6,
        x - nx,
        y - ny,
      );
      c.fill();
    }
    spot(x, y, M.red);
  }

  private draw(): void {
    const M = MINI_MAP;
    const {map} = this;
    const {width: w, height: h} = this.paper;
    const c = this.paper.getContext("2d");
    if (!c) {
      return;
    }
    const g = map.ground;
    const step = ((g.width - 1) * g.cell) / w;
    const px = (x: number): number => (x - g.x0) / step;
    const pz = (z: number): number => (z - g.z0) / step;

    const land = c.createImageData(w, h);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const x = g.x0 + (i + 0.5) * step;
        const z = g.z0 + (j + 0.5) * step;
        const y = heightAt(g, x, z);
        const o = (j * w + i) * 4;
        land.data[o + 3] = 255;
        if (y <= 0) {
          land.data.set(M.sea, o);
          continue;
        }
        const up = Math.min(1, y / M.hill);
        // Lit from the top left, as maps are.
        const slope = y - heightAt(g, x - step, z - step);
        const lit = 1 + Math.max(-0.3, Math.min(0.2, (slope / step) * M.shade));
        for (let k = 0; k < 3; k++) {
          land.data[o + k] = (M.low[k] + (M.high[k] - M.low[k]) * up) * lit;
        }
      }
    }
    c.putImageData(land, 0, 0);

    const trace = (shapes: Shapes, i: number): void => {
      const at = shapes.starts[i] * 2;
      for (let k = 0; k < shapes.counts[i]; k++) {
        const x = px(shapes.coords[at + k * 2]);
        const y = pz(shapes.coords[at + k * 2 + 1]);
        if (k) {
          c.lineTo(x, y);
        } else {
          c.moveTo(x, y);
        }
      }
    };
    const {areas, roads, piers, buildings} = map;
    // The built-up parts are the ground that the woods and beaches are on.
    for (const [name, colour] of Object.entries(M.areas).reverse()) {
      const kind = AREA_KINDS.indexOf(name as (typeof AREA_KINDS)[number]);
      c.fillStyle = colour;
      for (let i = 0; i < areas.count; i++) {
        if (areas.meta.kind[i] === kind) {
          c.beginPath();
          trace(areas, i);
          c.fill();
        }
      }
    }
    c.fillStyle = M.pond;
    for (const {ring} of map.ponds) {
      c.beginPath();
      ring.forEach(([x, z]) => c.lineTo(px(x), pz(z)));
      c.fill();
    }
    c.lineJoin = c.lineCap = "round";
    c.strokeStyle = M.pier;
    c.lineWidth = 12 / step;
    c.beginPath();
    for (let i = 0; i < piers.count; i++) {
      trace(piers, i);
    }
    c.stroke();
    // The least of them first, so that the main ones lie over them.
    c.strokeStyle = M.road;
    for (let kind = M.roads.length - 1; kind >= 0; kind--) {
      c.lineWidth = M.roads[kind] / step;
      c.beginPath();
      for (let i = 0; i < roads.count; i++) {
        if (roads.meta.kind[i] === kind) {
          trace(roads, i);
        }
      }
      c.stroke();
    }
    c.fillStyle = M.building;
    const roof = BUILDING_KINDS.indexOf("roof");
    for (let i = 0; i < buildings.count; i++) {
      if (buildings.meta.kind[i] !== roof) {
        c.beginPath();
        trace(buildings, i);
        c.fill();
      }
    }
  }
}
