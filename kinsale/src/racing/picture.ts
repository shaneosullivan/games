import {t} from "../core/words";
import {Time, clockOf, dayOf} from "./times";
import type {Track} from "./track";

// The picture of a time to send to somebody: drawn here and not taken of the
// screen, so that it is the same shape and as sharp whatever it was done on.

const WIDE = 1080;
const TALL = 1350;
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

export function drawTimes(
  track: Track,
  time: number,
  times: ReadonlyArray<Time>,
  place: number,
  car?: string,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = WIDE;
  canvas.height = TALL;
  const c = canvas.getContext("2d")!;
  const sky = c.createLinearGradient(0, 0, 0, TALL);
  sky.addColorStop(0, "#1467b8");
  sky.addColorStop(0.55, "#3f9be0");
  sky.addColorStop(1, "#0d3f74");
  c.fillStyle = sky;
  c.fillRect(0, 0, WIDE, TALL);
  const size = 30;
  for (const top of [0, TALL - size * 2]) {
    for (let k = 0; k < WIDE / size; k++) {
      for (let row = 0; row < 2; row++) {
        c.fillStyle = (k + row) % 2 ? "#14181d" : "#ffffff";
        c.fillRect(k * size, top + row * size, size, size);
      }
    }
  }
  const say = (
    words: string,
    x: number,
    y: number,
    font: string,
    colour = "#ffffff",
    align: CanvasTextAlign = "center",
  ): void => {
    c.font = `${font} ${FONT}`;
    c.fillStyle = colour;
    c.textAlign = align;
    c.fillText(words, x, y);
  };
  say(t(track.plan.name), WIDE / 2, 168, "900 88px");
  say(
    `${t("Kinsale")} · ${car ? t(car) : t("Time Trial")}`,
    WIDE / 2,
    226,
    "600 38px",
  );

  // The way it goes, seen from above.
  const {x, z, count} = track;
  const [x0, x1] = [Math.min(...x), Math.max(...x)];
  const [z0, z1] = [Math.min(...z), Math.max(...z)];
  const scale = Math.min(560 / (x1 - x0), 400 / (z1 - z0));
  const left = WIDE / 2 - ((x1 - x0) * scale) / 2;
  const top = 460 - ((z1 - z0) * scale) / 2;
  const trace = (wide: number, colour: string): void => {
    c.beginPath();
    for (let k = 0; k < count; k += 2) {
      c.lineTo(left + (x[k] - x0) * scale, top + (z[k] - z0) * scale);
    }
    c.closePath();
    c.lineJoin = "round";
    c.lineWidth = wide;
    c.strokeStyle = colour;
    c.stroke();
  };
  trace(20, "rgba(6,32,62,0.5)");
  trace(9, "#ffffff");
  c.fillStyle = "#ffd23a";
  c.beginPath();
  c.arc(left + (x[0] - x0) * scale, top + (z[0] - z0) * scale, 15, 0, 7);
  c.fill();

  say(clockOf(time), WIDE / 2, 826, "900 150px", "#ffd23a");
  if (place === 0) {
    say(t("New best time!"), WIDE / 2, 888, "800 44px");
  }
  const rows = times.slice(0, 5);
  rows.forEach((one, k) => {
    const y = 966 + k * 62;
    if (k === place) {
      c.fillStyle = "rgba(255,210,58,0.28)";
      c.beginPath();
      c.roundRect(150, y - 43, WIDE - 300, 58, 18);
      c.fill();
    }
    const mine = k === place ? "800" : "600";
    say(`${k + 1}`, 206, y, `${mine} 38px`);
    say(clockOf(one.time), 280, y, `${mine} 38px`, "#ffffff", "left");
    say(dayOf(one.when), WIDE - 186, y, `${mine} 32px`, "#ffffff", "right");
  });
  return new Promise((done, fail) =>
    canvas.toBlob(
      made => (made ? done(made) : fail(new Error("no picture"))),
      "image/png",
    ),
  );
}
