import * as THREE from "three";
import {At, Bulbs, Kit, board, sitter} from "./kit";

// What there is between the rides: the way in, the stalls down the middle, and
// the strings of lights from pole to pole. `low` is how high the grass is.

const WARM = [0xffe2a0, 0xff7a5a, 0x8fe0ff, 0xa8ff9a] as const;
const FRONT = -66;

export function buildStalls(
  low: (u: number, v: number) => number,
): THREE.Group {
  const group = new THREE.Group();
  const k = new Kit();
  const bulbs = new Bulbs();
  const say = (
    words: string,
    wide: number,
    tall: number,
    at: At,
    turn: number,
    ground = "#8e1b2c",
    ink = "#ffdf7a",
  ): void => {
    const sign = board(words, wide, tall, ground, ink);
    sign.position.set(...at);
    sign.rotation.y = turn;
    group.add(sign);
  };

  // ---- the arch ------------------------------------------------------------
  const y = Math.max(low(FRONT, -6), low(FRONT, 6));
  for (const s of [-1, 1]) {
    k.box([1.1, 6, 1.1], 0xf7efdb, [FRONT, y + 2, s * 6]);
    for (let n = 0; n < 5; n++) {
      k.box([1.14, 0.55, 1.14], 0xc9242c, [FRONT, y + 0.3 + n * 1.1, s * 6]);
    }
    k.ball(0.62, 0xe9b843, [FRONT, y + 5.5, s * 6]);
    for (let n = 0; n < 9; n++) {
      for (const d of [-0.5, 0.5]) {
        bulbs.one([FRONT - 0.6, y + 0.5 + n * 0.55, s * 6 + d], WARM[n % 4]);
      }
    }
  }
  k.box([0.5, 1.9, 11], 0x8e1b2c, [FRONT, y + 5.5, 0]);
  for (const [face, turn] of [
    [-1, -Math.PI / 2],
    [1, Math.PI / 2],
  ]) {
    say("BELGOOLY FAIR", 10.6, 1.7, [FRONT + face * 0.27, y + 5.5, 0], turn);
  }
  for (let n = 0; n <= 22; n++) {
    const z = -5.5 + n * 0.5;
    bulbs.one([FRONT - 0.3, y + 6.5, z], WARM[n % 4]);
    bulbs.one([FRONT - 0.3, y + 4.52, z], WARM[(n + 2) % 4]);
  }

  // ---- lights down the middle ----------------------------------------------
  const poles: Array<[At, At]> = [];
  for (let u = -58; u <= 42; u += 20) {
    const pair = [-7.5, 7.5].map((v): At => {
      const foot = low(u, v);
      k.pole([u, foot - 0.5, v], [u, foot + 5.6, v], 0.07, 0xf7efdb);
      k.ball(0.16, 0xe9b843, [u, foot + 5.7, v]);
      return [u, foot + 5.5, v];
    });
    bulbs.string(pair[0], pair[1], 18, 0.55, WARM);
    poles.push([pair[0], pair[1]]);
  }
  poles.slice(1).forEach(([left, right], n) => {
    bulbs.string(poles[n][0], left, 24, 0.6, WARM);
    bulbs.string(poles[n][1], right, 24, 0.6, WARM);
  });

  // ---- the stalls ----------------------------------------------------------
  /** A stall with its counter to -u, as they come up from the gate. */
  const stall = (
    u: number,
    v: number,
    stripe: number,
    words: string,
  ): number => {
    const foot = Math.max(low(u - 1.5, v), low(u + 1.5, v));
    k.box([2.6, 1.5, 3.6], stripe, [u, foot + 0.25, v]);
    k.box([2.9, 0.09, 3.9], 0xf7efdb, [u, foot + 1.02, v]);
    for (const du of [-1.2, 1.2]) {
      for (const dv of [-1.7, 1.7]) {
        k.pole(
          [u + du, foot, v + dv],
          [u + du, foot + 2.7, v + dv],
          0.05,
          0xf7efdb,
        );
      }
    }
    k.add(
      new THREE.ConeGeometry(2.75, 1.1, 4, 1).rotateY(Math.PI / 4),
      stripe,
      [u, foot + 3.2, v],
      [0, 0, 0],
      [0.9, 1, 1.15],
    );
    say(words, 3.5, 0.55, [u - 1.78, foot + 2.62, v], -Math.PI / 2);
    say(words, 3.5, 0.55, [u + 1.78, foot + 2.62, v], Math.PI / 2);
    for (let n = 0; n <= 8; n++) {
      for (const s of [-1, 1]) {
        bulbs.one(
          [u + s * 1.8, foot + 2.28, v - 1.7 + n * 0.425],
          WARM[n % 4],
          0.07,
        );
      }
    }
    // Somebody to serve.
    sitter(k, 0xffffff, 0x4a2c1a, 0xe8b894, [u + 0.3, foot + 0.86, v]);
    return foot + 1.07;
  };
  let top = stall(-31, 0, 0xe8709a, "CANDY FLOSS");
  for (let n = 0; n < 7; n++) {
    const v = -1.5 + n * 0.5;
    const colour = [0xffa8cf, 0xa8dcff, 0xffd0e4][n % 3];
    if (Math.abs(v) > 0.3) {
      k.pole([-32, top, v], [-32, top + 0.32, v], 0.014, 0xfaf3e0, 5);
      k.ball(0.17, colour, [-32, top + 0.45, v], [1, 1.25, 1]);
      k.ball(0.11, colour, [-31.95, top + 0.58, v + 0.06]);
    }
  }
  top = stall(0, 0, 0xe9a72c, "CHIPS & BURGERS");
  for (let n = 0; n < 5; n++) {
    const v = -1.3 + n * 0.65;
    k.drum(0.11, 0.07, 0.17, n % 2 ? 0xffffff : 0xc9242c, [-1, top, v], 10);
    for (let c = 0; c < 6; c++) {
      k.box(
        [0.025, 0.14, 0.025],
        0xf6c64a,
        [-1 + Math.sin(c * 2) * 0.05, top + 0.2, v + Math.cos(c * 2) * 0.05],
        [Math.sin(c) * 0.3, 0, Math.cos(c * 3) * 0.3],
      );
    }
  }
  top = stall(26, 0, 0x2f9ab8, "HOOK A DUCK");
  k.drum(1.1, 1.1, 0.03, 0x4fb8e0, [24.9, top, 0], 24);
  for (let n = 0; n < 9; n++) {
    const a = (n / 9) * Math.PI * 2;
    const [u, v] = [24.9 + Math.sin(a) * 0.75, Math.cos(a) * 0.75];
    const turn: At = [0, a, 0];
    k.ball(0.11, 0xffd92e, [u, top + 0.08, v], [1, 0.75, 1.35], turn);
    k.ball(0.07, 0xffd92e, [
      u + Math.sin(a) * 0.08,
      top + 0.2,
      v + Math.cos(a) * 0.08,
    ]);
    k.ball(
      0.03,
      0xf07a1e,
      [u + Math.sin(a) * 0.16, top + 0.19, v + Math.cos(a) * 0.16],
      [1, 0.5, 1.3],
      turn,
    );
  }
  // Something to win.
  for (let n = 0; n < 4; n++) {
    const v = -1.3 + n * 0.87;
    const fur = [0x9a5f34, 0xe8709a, 0x6fb7e8, 0xf2e2c2][n];
    const at = (du: number, dy: number, dv: number): At => [
      27 + du,
      top + 1 + dy,
      v + dv,
    ];
    k.ball(0.17, fur, at(0, 0, 0), [0.9, 1.15, 1]);
    k.ball(0.14, fur, at(-0.02, 0.27, 0));
    for (const s of [-1, 1]) {
      k.ball(0.05, fur, at(0, 0.39, s * 0.1));
      k.ball(0.07, fur, at(-0.08, -0.15, s * 0.13));
      k.ball(0.016, 0x111111, at(-0.15, 0.3, s * 0.05));
    }
  }
  group.add(k.mesh());
  bulbs.addTo(group);
  return group;
}

/** What nobody is to walk through: middles, and how far out each goes. */
export const STANDS: ReadonlyArray<readonly [number, number, number, number]> =
  [
    [FRONT, -6, 0.6, 0.6],
    [FRONT, 6, 0.6, 0.6],
    [-31, 0, 1.5, 2],
    [0, 0, 1.5, 2],
    [26, 0, 1.5, 2],
  ];
