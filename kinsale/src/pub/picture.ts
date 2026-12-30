import {PUB} from "../config";
import {t} from "../core/words";
import {dayOf} from "../racing/times";
import {type Brand, MARKS, NAMES, type Score, shown, verdictOf} from "./stout";

// The picture of a pint to send to somebody, with what it was worth. Drawn here
// and not taken of the screen, as the one of a time round a track is
// (racing/picture.ts).

const WIDE = 1080;
const TALL = 1350;
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

export interface Poured {
  brand: Brand;
  /** As much of the glass as is full, and as much as is head. */
  full: number;
  head: number;
  /** How uneven that is, from 0 to 1. */
  coarse: number;
}

export function drawPint(
  {brand, full, head, coarse}: Poured,
  {marks, total}: Score,
  best: boolean,
): Promise<Blob> {
  const board = document.createElement("canvas");
  board.width = WIDE;
  board.height = TALL;
  const c = board.getContext("2d")!;
  const wall = c.createLinearGradient(0, 0, 0, TALL);
  wall.addColorStop(0, "#5c1a17");
  wall.addColorStop(0.6, "#3a100f");
  wall.addColorStop(1, "#1b0908");
  c.fillStyle = wall;
  c.fillRect(0, 0, WIDE, TALL);
  const glow = c.createRadialGradient(290, 560, 40, 290, 560, 620);
  glow.addColorStop(0, "rgba(255,190,110,0.42)");
  glow.addColorStop(1, "rgba(255,190,110,0)");
  c.fillStyle = glow;
  c.fillRect(0, 0, WIDE, TALL);
  c.strokeStyle = "#d6ac52";
  c.lineWidth = 8;
  c.strokeRect(26, 26, WIDE - 52, TALL - 52);

  const say = (
    words: string,
    x: number,
    y: number,
    font: string,
    colour = "#fff6e2",
    align: CanvasTextAlign = "center",
    most?: number,
  ): void => {
    c.font = `${font} ${FONT}`;
    c.fillStyle = colour;
    c.textAlign = align;
    c.fillText(words, x, y, most);
  };
  say("Sam's Bar", WIDE / 2, 150, "900 96px");
  say(`${t("Kinsale")} · ${NAMES[brand]}`, WIDE / 2, 212, "600 38px");

  // The bar it stands on.
  const foot = 850;
  const wood = c.createLinearGradient(0, foot - 26, 0, foot + 70);
  wood.addColorStop(0, "#a34a30");
  wood.addColorStop(1, "#5a2015");
  c.fillStyle = wood;
  c.fillRect(30, foot - 26, WIDE - 60, 84);

  // The glass, from the same measurements as the one in the pub.
  const {tall, base, wall: side} = PUB.glass;
  const sides = PUB.glass[brand];
  const scale = 560 / tall;
  const middle = 290;
  const wideAt = (y: number): number => {
    for (let k = 1; k < sides.length; k++) {
      const [y0, r0] = sides[k - 1];
      const [y1, r1] = sides[k];
      if (y <= y1) {
        return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
      }
    }
    return sides[sides.length - 1][1];
  };
  const shape = (from: number, to: number, less: number): void => {
    c.beginPath();
    const many = 40;
    for (let k = 0; k <= many; k++) {
      const y = from + ((to - from) * k) / many;
      c.lineTo(middle + (wideAt(y) - less) * scale, foot - y * scale);
    }
    for (let k = many; k >= 0; k--) {
      const y = from + ((to - from) * k) / many;
      c.lineTo(middle - (wideAt(y) - less) * scale, foot - y * scale);
    }
    c.closePath();
  };
  c.fillStyle = "rgba(255,255,255,0.16)";
  shape(0, tall, 0);
  c.fill();
  const inside = tall - base;
  const top = base + inside * Math.min(1, full);
  const under = Math.max(base, top - inside * head);
  const dark = c.createLinearGradient(middle - 160, 0, middle + 160, 0);
  dark.addColorStop(0, "#4a120b");
  dark.addColorStop(0.16, "#120706");
  dark.addColorStop(0.84, "#120706");
  dark.addColorStop(1, "#4a120b");
  c.fillStyle = dark;
  shape(base, top, side);
  c.fill();
  c.save();
  shape(under, top, side);
  c.fillStyle = "#efdcb4";
  c.fill();
  c.clip();
  // The big bubbles of one that was poured too hard.
  for (let k = 0; k < 90 * coarse; k++) {
    const a = (k * 0.8191725134) % 1;
    const b = (k * 0.6710436067) % 1;
    c.strokeStyle = "rgba(120,84,44,0.55)";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(
      middle + (a * 2 - 1) * 165,
      foot - (under + (top - under) * b) * scale,
      5 + ((k * 7) % 11),
      0,
      7,
    );
    c.stroke();
  }
  c.restore();
  c.strokeStyle = "rgba(255,255,255,0.6)";
  c.lineWidth = 5;
  shape(0, tall, 0);
  c.stroke();
  c.fillStyle = "rgba(255,255,255,0.22)";
  c.beginPath();
  c.roundRect(middle - 112, foot - tall * scale + 60, 18, 400, 9);
  c.fill();
  say(
    NAMES[brand],
    middle,
    foot - 0.075 * scale,
    "800 46px",
    brand === "murphys" ? "#ff6a5c" : "#e8c877",
  );

  const right = 745;
  say(total.toFixed(1), right, 540, "900 210px", "#ffd23a");
  say("/ 10", right, 606, "800 50px");
  say(t(verdictOf(total)), right, 692, "900 50px", "#fff6e2", "center", 520);
  if (best) {
    say(`⭐ ${t("Your best yet!")}`, right, 752, "700 36px", "#ffd23a");
  }
  marks.forEach((mark, k) => {
    const {id, got} = mark;
    const {words, part} = shown(mark);
    const y = 966 + k * 45;
    say(t(MARKS[id]), 90, y, "600 32px", "#fff6e2", "left", 520);
    c.fillStyle = "rgba(255,255,255,0.18)";
    c.beginPath();
    c.roundRect(640, y - 20, 220, 18, 9);
    c.fill();
    if (part > 0) {
      const good = got < 0 ? 0 : part;
      c.fillStyle = good > 0.8 ? "#4cc274" : good > 0.4 ? "#ffc13a" : "#ff6a5c";
      c.beginPath();
      c.roundRect(640, y - 20, Math.max(18, 220 * part), 18, 9);
      c.fill();
    }
    say(words, WIDE - 90, y, "700 32px", "#fff6e2", "right");
  });
  say(dayOf(Date.now()), WIDE / 2, TALL - 56, "600 28px", "#d9b98c");
  return new Promise((done, fail) =>
    board.toBlob(
      made => (made ? done(made) : fail(new Error("no picture"))),
      "image/png",
    ),
  );
}
