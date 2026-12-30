import * as THREE from "three";
import {SUMMERCOVE} from "../config";
import {MeshBuilder, Paint} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {block, sash, slab, wallBetween} from "./openings";
import {placard} from "./signs";
import {drum} from "./trimmings";

// The old schoolhouse of Summercove National School, on the Ardbrack road: its
// name and crest up on the gable, and the tall windows down the side of it.
// The house itself comes from the map and the survey. From Street View,
// September 2019; the crest is only like the one there.

const S = SUMMERCOVE;
const CLEAR = {roughness: 0.6, transparent: true, depthWrite: false};

export function buildSummercove(): THREE.Group {
  const group = new THREE.Group();
  const b = new MeshBuilder({cell: 90});
  b.bare(0.3);
  const {f, wide} = wallBetween(b, S.left, S.right, S.floor);
  const gable = f.face("front", 0);
  const mid = wide / 2;

  group.add(
    placard(
      gable.at(mid, S.lines.up, 0.05),
      gable.out,
      S.lines.wide,
      S.lines.tall,
      [768, 264],
      (c, w, h) => {
        c.textAlign = "center";
        c.textBaseline = "middle";
        // Raised letters: the edge of each is in its own shadow.
        ["S.N. Chóbh", "Chionn tSáile"].forEach((line, k) => {
          const y = h * (0.29 + k * 0.46);
          c.font = `800 ${h * 0.4}px Arial, sans-serif`;
          c.fillStyle = "#17306a";
          c.fillText(line, w / 2 + 4, y + 4, w * 0.97);
          c.fillStyle = S.blue;
          c.fillText(line, w / 2, y, w * 0.97);
        });
      },
      CLEAR,
    ),
    placard(
      gable.at(mid, S.crest.up, 0.05),
      gable.out,
      S.crest.wide,
      S.crest.wide,
      [256, 256],
      crest,
      CLEAR,
    ),
    placard(
      gable.at(S.office.in, S.office.up, 0.05),
      gable.out,
      S.office.wide,
      S.office.tall,
      [160, 116],
      (c, w, h) => {
        c.fillStyle = S.blue;
        c.fillRect(0, 0, w, h);
        c.fillStyle = "#f4f4f0";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.font = `700 ${h * 0.36}px Arial, sans-serif`;
        c.fillText("OIFIG", w / 2, h * 0.34, w * 0.9);
        c.fillText("➜", w / 2, h * 0.72, w * 0.9);
      },
    ),
  );

  // The slit that lets air into the roof.
  const dark = new Paint(0x3a3733, LAYER.plain);
  const {slit} = S;
  slab(
    b,
    gable,
    mid - slit.wide / 2,
    slit.up - slit.tall / 2,
    mid + slit.wide / 2,
    slit.up + slit.tall / 2,
    0.03,
    dark,
  );
  // The chimney, with two pots.
  const {back, ridge, tall} = S.chimney;
  const cream = new Paint(0xe6dcc6, LAYER.render);
  const cap = new Paint(0xa6917f, LAYER.concrete);
  const deep = [back, back + 0.6] as const;
  const top = ridge + tall;
  block(b, f, [mid - 0.5, mid + 0.5], deep, [ridge - 0.7, top], cream, cap);
  block(
    b,
    f,
    [mid - 0.57, mid + 0.57],
    [deep[0] - 0.07, deep[1] + 0.07],
    [top - 0.12, top],
    cap,
    cap,
  );
  for (const u of [-0.24, 0.24]) {
    const p = f.at(mid + u, back + 0.3, top);
    drum(
      b,
      p.x,
      p.y,
      p.z,
      0.13,
      0.1,
      0.42,
      8,
      new Paint(0xc48a5e, LAYER.plain),
    );
  }
  const side = f.face("left", 0);
  const frame = new Paint(0xf0efea, LAYER.plain);
  const stone = new Paint(0xa6917f, LAYER.concrete);
  for (const at of S.windows.at) {
    sash(b, side, {
      at,
      sill: S.windows.sill,
      wide: S.windows.wide,
      tall: S.windows.tall,
      panes: [2, 3],
      frame,
      rim: 0.1,
      stone,
      ledge: true,
    });
  }
  group.add(b.tiles(townMaterial()));
  return group;
}

/** A blue ring with the name round it, and a ship on the sea inside. */
function crest(c: CanvasRenderingContext2D, w: number): void {
  const m = w / 2;
  const ring = (r: number, color: string): void => {
    c.beginPath();
    c.arc(m, m, r, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  };
  ring(m * 0.98, S.blue);
  ring(m * 0.64, "#f1f2ee");
  c.fillStyle = "#f1f2ee";
  c.font = `700 ${w * 0.115}px Arial, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  const round = (text: string, middle: number, over: boolean): void => {
    [...text].forEach((letter, k) => {
      const turn = (k - (text.length - 1) / 2) * 0.24;
      const a = over ? middle + turn : middle - turn;
      c.save();
      c.translate(m + Math.cos(a) * m * 0.81, m + Math.sin(a) * m * 0.81);
      c.rotate(over ? a + Math.PI / 2 : a - Math.PI / 2);
      c.fillText(letter, 0, 0);
      c.restore();
    });
  };
  round("S.N. CHÓBH", -Math.PI / 2, true);
  round("CHIONN tSÁILE", Math.PI / 2, false);
  c.fillStyle = S.blue;
  c.beginPath();
  c.moveTo(m * 0.62, m * 1.1);
  c.lineTo(m * 1.4, m * 1.1);
  c.lineTo(m * 1.25, m * 1.3);
  c.lineTo(m * 0.76, m * 1.3);
  c.fill();
  for (const [x, tall, wide] of [
    [0.86, 0.5, 0.2],
    [1.12, 0.62, 0.24],
  ]) {
    c.beginPath();
    c.moveTo(m * x, m * (1.06 - tall));
    c.quadraticCurveTo(
      m * (x + wide * 1.4),
      m * 0.85,
      m * (x + wide),
      m * 1.06,
    );
    c.lineTo(m * x, m * 1.06);
    c.fill();
  }
}
