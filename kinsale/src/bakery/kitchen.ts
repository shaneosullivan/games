import * as THREE from "three";
import {BAKERY} from "../config";
import {type Draw, Joinery} from "../pub/joinery";

// The kitchen of the Lemon Leaf: a wooden worktop with the cooker let into the
// middle of it, white tiles behind, green cupboards, and an oven at the height of
// their eyes to the right. What is at each height is measured from the worktop.

const SAGE = 0x7d9a78;
const DARK = 0x5f7a5c;
const CREAM = 0xf3ecd9;
const OAK = 0xd9a86c;
const STEEL = 0xc6cacd;
const IRON = 0x17181a;
const BRASS = 0xd8a648;
const LEMON = 0xf6d32d;
const LEAF = 0x3f7a3a;
const WALL = -0.5;

const tiles: Draw = (g, w, h) => {
  g.fillStyle = "#cfc9ba";
  g.fillRect(0, 0, w, h);
  const [n, rows] = [22, 20];
  for (let j = 0; j < rows; j++) {
    for (let i = -1; i < n; i++) {
      const x = ((i + (j % 2) / 2) * w) / n;
      const light = 92 + ((i * 7 + j * 13) % 5) * 0.9;
      g.fillStyle = `hsl(48, 30%, ${light}%)`;
      g.fillRect(x + 2, (j * h) / rows + 2, w / n - 3, h / rows - 3);
    }
  }
};

/** The garden at the back, through the window. */
const outside: Draw = (g, w, h) => {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#8ec6ee");
  sky.addColorStop(0.7, "#dff0f7");
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#7fae5d";
  g.beginPath();
  g.ellipse(w * 0.3, h * 1.05, w * 0.7, h * 0.4, 0, 0, 7);
  g.fill();
  g.fillStyle = "#5f9448";
  g.beginPath();
  g.ellipse(w * 0.9, h * 1.05, w * 0.5, h * 0.36, 0, 0, 7);
  g.fill();
  // A lemon tree, as it would be.
  g.fillStyle = "#6a4a30";
  g.fillRect(w * 0.66, h * 0.5, w * 0.025, h * 0.35);
  for (let k = 0; k < 60; k++) {
    const a = k * 2.4;
    const r = Math.sqrt(k / 60);
    const [x, y] = [
      w * (0.672 + 0.17 * r * Math.cos(a)),
      h * (0.38 + 0.2 * r * Math.sin(a)),
    ];
    g.fillStyle = k % 6 ? ["#3f7a3a", "#4f8f46", "#346a33"][k % 3] : "#f6d32d";
    g.beginPath();
    g.arc(x, y, w * (k % 6 ? 0.03 : 0.014), 0, 7);
    g.fill();
  }
};

const board: Draw = (g, w, h) => {
  g.fillStyle = "#2c3430";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#f4f0e2";
  g.textAlign = "center";
  g.font = `italic 700 ${h * 0.2}px Georgia, serif`;
  g.fillText("The Lemon Leaf", w / 2, h * 0.28, w * 0.86);
  g.font = `${h * 0.19}px system-ui, sans-serif`;
  g.fillText("🍳 🥞 🧁 🍌 🎂 🍕 🍏", w / 2, h * 0.62, w * 0.9);
  g.strokeStyle = "#f6d32d";
  g.lineWidth = h * 0.012;
  g.beginPath();
  g.moveTo(w * 0.2, h * 0.78);
  g.quadraticCurveTo(w * 0.5, h * 0.86, w * 0.8, h * 0.78);
  g.stroke();
};

export interface Kitchen {
  group: THREE.Group;
  /** How high the flames are, from 0 to 1. */
  flame(much: number, time: number): void;
  oven(open: number, lit: number): void;
}

export function buildKitchen(): Kitchen {
  const j = new Joinery();
  const ring = [0, 0] as const;
  const hob = {wide: 0.27, back: -0.26, front: 0.24};
  // The worktop, in four, round where the cooker is.
  const top = (x0: number, x1: number, z0: number, z1: number): void =>
    j.box(
      "wood",
      [(x0 + x1) / 2, -0.02, (z0 + z1) / 2],
      [x1 - x0, 0.04, z1 - z0],
      OAK,
    );
  top(-2.1, -hob.wide, WALL, 0.34);
  top(hob.wide, 2.1, WALL, 0.34);
  top(-hob.wide, hob.wide, WALL, hob.back);
  top(-hob.wide, hob.wide, hob.front, 0.34);
  j.box("metal", [0, -0.032, -0.01], [hob.wide * 2, 0.012, 0.5], 0xd5d8da);
  for (const [x, z, wide, deep] of [
    [0, hob.back, hob.wide * 2, 0.008],
    [0, hob.front, hob.wide * 2, 0.008],
    [-hob.wide, -0.01, 0.008, 0.5],
    [hob.wide, -0.01, 0.008, 0.5],
  ]) {
    j.box("metal", [x, -0.01, z], [wide, 0.026, deep], STEEL);
  }
  // The burner, and the iron that the pan sits on.
  j.turned(
    "paint",
    [ring[0], -0.027, ring[1]],
    [
      [0.088, 0],
      [0.086, 0.01],
      [0.03, 0.012],
      [0, 0.014],
    ],
    IRON,
    32,
  );
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + Math.PI / 4;
    j.rod(
      "paint",
      [Math.cos(a) * 0.05, -0.011, Math.sin(a) * 0.05],
      [Math.cos(a) * 0.19, -0.011, Math.sin(a) * 0.19],
      0.0055,
      IRON,
    );
    j.rod(
      "paint",
      [Math.cos(a) * 0.185, -0.011, Math.sin(a) * 0.185],
      [Math.cos(a) * 0.185, -0.028, Math.sin(a) * 0.185],
      0.0055,
      IRON,
    );
  }
  // Cupboards under it all, with the knobs of the cooker.
  j.box("paint", [0, -0.48, 0.05], [4.2, 0.88, 0.5], SAGE);
  for (let k = -5; k <= 5; k++) {
    j.box("paint", [k * 0.4, -0.45, 0.305], [0.36, 0.66, 0.018], DARK);
    j.box("paint", [k * 0.4, -0.45, 0.312], [0.28, 0.58, 0.018], SAGE);
    j.rod(
      "metal",
      [k * 0.4 - 0.04, -0.17, 0.335],
      [k * 0.4 + 0.04, -0.17, 0.335],
      0.006,
      BRASS,
    );
  }
  for (const x of [-0.16, -0.08, 0, 0.08, 0.16]) {
    j.rod("metal", [x, -0.07, 0.3], [x, -0.07, 0.335], 0.018, BRASS, 0.016, 18);
  }
  j.box("tiles", [0, -0.92, 1.2], [6, 0.04, 2.6], 0xd9c9b4);

  // The wall behind.
  j.picture([0, 0.5, WALL], [4.2, 1], 0, tiles, {sharp: 300});
  j.box("ceiling", [0, 1.55, WALL - 0.01], [4.2, 1.1, 0.02], CREAM);
  j.box("wood", [0, 1.0, WALL + 0.012], [4.2, 0.03, 0.03], OAK);
  // A window, on the left.
  j.picture([-0.95, 0.83, WALL + 0.006], [0.72, 0.62], 0, outside, {lit: 1.25});
  for (const [x, y, w, h] of [
    [-0.95, 1.15, 0.8, 0.05],
    [-0.95, 0.5, 0.86, 0.045],
    [-1.33, 0.83, 0.05, 0.66],
    [-0.57, 0.83, 0.05, 0.66],
    [-0.95, 0.83, 0.028, 0.62],
    [-0.95, 0.86, 0.72, 0.024],
  ]) {
    j.box("paint", [x, y, WALL + 0.02], [w, h, 0.035], CREAM);
  }
  for (const x of [-1.2, -1.02, -0.72]) {
    // Herbs on the sill.
    j.box("paint", [x, 0.515, WALL + 0.06], [0.14, 0.02, 0.12], CREAM);
    j.turned(
      "paint",
      [x, 0.525, WALL + 0.06],
      [
        [0.028, 0],
        [0.038, 0.06],
        [0.042, 0.06],
        [0.042, 0.072],
        [0, 0.07],
      ],
      0xc46f46,
    );
    for (let k = 0; k < 12; k++) {
      const a = k * 2.4;
      const r = 0.03 * Math.sqrt(k / 5);
      j.box(
        "paint",
        [
          x + Math.cos(a) * r,
          0.62 + ((k * 7) % 5) * 0.012,
          WALL + 0.06 + Math.sin(a) * r,
        ],
        [0.03, 0.006, 0.017],
        k % 2 ? LEAF : 0x5b9a4c,
        [a, a * 2, 0.5],
      );
    }
  }
  // Shelves, and what is on them.
  for (const y of [0.56, 0.86]) {
    j.box("wood", [0.28, y, WALL + 0.08], [0.9, 0.024, 0.16], OAK);
    for (const x of [-0.08, 0.64]) {
      j.box("metal", [x, y - 0.045, WALL + 0.06], [0.012, 0.07, 0.11], BRASS);
    }
  }
  [0xfffaf0, 0xe8c583, 0x9a5b35, 0xf6e3b0, 0x6f8f3e, 0xd98b4a].forEach(
    (fill, k) => {
      const x = -0.08 + k * 0.145;
      j.turned(
        "gloss",
        [x, 0.572, WALL + 0.08],
        [
          [0.043, 0],
          [0.046, 0.01],
          [0.046, 0.09],
          [0.038, 0.11],
        ],
        fill,
        20,
      );
      j.disc("wood", [x, 0.682, WALL + 0.08], 0.041, 0.018, 0xb98550);
    },
  );
  for (const [k, colour] of [
    0xeef2f4, 0xbcd3c2, 0xf3d9a0, 0xeef2f4,
  ].entries()) {
    for (let n = 0; n < 4; n++) {
      j.turned(
        "gloss",
        [-0.04 + k * 0.2, 0.874 + n * 0.018, WALL + 0.085],
        [
          [0.03, 0],
          [0.07, 0.022],
          [0.067, 0.022],
          [0.03, 0.004],
        ],
        colour,
        24,
      );
    }
  }
  // Loaves, just out.
  for (const [x, z, a] of [
    [0.72, -0.31, 0.25],
    [0.86, -0.34, -0.15],
  ]) {
    j.at(x, 0, z, a, () => {
      j.add(
        "paint",
        new THREE.SphereGeometry(1, 22, 12)
          .scale(0.055, 0.052, 0.12)
          .translate(0, 0.045, 0),
        0xb06a2c,
      );
      for (const s of [-0.06, -0.02, 0.02, 0.06]) {
        j.box(
          "paint",
          [0, 0.094 - Math.abs(s) * 0.22, s],
          [0.06, 0.006, 0.01],
          0xe8c48a,
          [0, 0.5, 0],
        );
      }
    });
  }
  // A bowl of lemons, which are what it is called after.
  j.turned(
    "gloss",
    [-0.4, 0, -0.32],
    [
      [0.045, 0],
      [0.1, 0.055],
      [0.108, 0.06],
      [0.1, 0.06],
      [0.05, 0.012],
      [0, 0.01],
    ],
    0x5d8fa8,
    36,
  );
  for (const [x, y, z, a] of [
    [-0.45, 0.06, -0.3, 0.3],
    [-0.36, 0.06, -0.29, 1.2],
    [-0.4, 0.062, -0.37, 2.1],
    [-0.41, 0.105, -0.325, 0.8],
  ]) {
    j.at(x, y, z, a, () => {
      j.turned(
        "gloss",
        [0, 0, 0],
        [
          [0, -0.05],
          [0.009, -0.043],
          [0.027, -0.025],
          [0.034, 0],
          [0.027, 0.025],
          [0.009, 0.043],
          [0, 0.05],
        ],
        LEMON,
        20,
        [0, 0, Math.PI / 2],
      );
      j.box(
        "paint",
        [0.052, 0.008, 0],
        [0.04, 0.003, 0.018],
        LEAF,
        [0, 0, 0.5],
      );
    });
  }
  // Spoons and things in a jar, beside the cooker.
  j.turned(
    "gloss",
    [0.32, 0, -0.38],
    [
      [0.045, 0],
      [0.05, 0.12],
      [0.046, 0.12],
      [0.04, 0.01],
    ],
    CREAM,
    24,
  );
  for (const [dx, dz, lean] of [
    [-0.02, 0, 0.18],
    [0.02, 0.01, -0.2],
    [0, -0.02, 0.02],
  ]) {
    j.rod(
      "wood",
      [0.32 + dx, 0.02, -0.38 + dz],
      [0.32 + dx - lean * 0.24, 0.25, -0.38 + dz],
      0.006,
      0xc79155,
    );
    j.add(
      "wood",
      new THREE.SphereGeometry(1, 14, 10)
        .scale(0.022, 0.034, 0.009)
        .translate(0.32 + dx - lean * 0.27, 0.275, -0.38 + dz),
      0xc79155,
    );
  }
  j.picture([0.28, 1.25, WALL + 0.02], [0.72, 0.36], 0, board, {sharp: 700});
  j.box("wood", [0.28, 1.25, WALL + 0.008], [0.77, 0.41, 0.02], 0xa36c3c);

  // The plate.
  const {at: plate} = BAKERY.views.plate;
  j.turned(
    "gloss",
    [plate[0], 0, plate[2]],
    [
      [0, 0.002],
      [0.085, 0.002],
      [0.15, 0.016],
      [0.154, 0.017],
      [0.152, 0.02],
      [0.095, 0.0105],
      [0, 0.0105],
    ],
    0x8fb4c4,
    64,
  );
  j.turned(
    "gloss",
    [plate[0], 0.0002, plate[2]],
    [
      [0.1445, 0.0185],
      [0.1465, 0.0193],
      [0.1485, 0.0197],
    ],
    0x3f6b80,
    64,
  );

  // The oven, in a cupboard of its own, with nothing in front of its inside but
  // the door.
  const [ox, oy] = BAKERY.views.oven.at;
  const front = -0.03;
  const [w, h] = [0.25, 0.19];
  for (const s of [-1, 1]) {
    j.box(
      "paint",
      [ox + s * (w + 0.06), 0.45, (WALL + front) / 2],
      [0.12, 0.9, front - WALL],
      SAGE,
    );
  }
  j.box(
    "paint",
    [ox, 0.07, (WALL + front) / 2],
    [w * 2, 0.155, front - WALL],
    SAGE,
  );
  j.box(
    "paint",
    [ox, 0.76, (WALL + front) / 2],
    [w * 2, 0.3, front - WALL],
    SAGE,
  );
  j.box(
    "metal",
    [ox, oy + h + 0.03, front + 0.004],
    [w * 2, 0.055, 0.012],
    STEEL,
  );
  for (const x of [-0.17, 0, 0.17]) {
    j.rod(
      "metal",
      [ox + x, oy + h + 0.03, front],
      [ox + x, oy + h + 0.03, front + 0.032],
      0.017,
      BRASS,
      0.015,
      18,
    );
  }
  const within = 0x2b2a2c;
  j.box("paint", [ox, oy - h + 0.002, -0.26], [w * 2, 0.01, 0.46], within);
  j.box("paint", [ox, oy + h, -0.26], [w * 2, 0.01, 0.46], within);
  j.box("paint", [ox, oy, WALL + 0.015], [w * 2, h * 2, 0.01], within);
  for (const s of [-1, 1]) {
    j.box("paint", [ox + s * w, oy, -0.26], [0.01, h * 2, 0.46], within);
  }
  for (let k = -5; k <= 5; k++) {
    j.rod(
      "metal",
      [ox + k * 0.045, oy - 0.055, WALL + 0.03],
      [ox + k * 0.045, oy - 0.055, front - 0.03],
      0.0028,
      STEEL,
    );
  }

  const group = j.build();

  const door = new THREE.Group();
  door.position.set(ox, oy - h, front + 0.004);
  const d = new Joinery();
  for (const s of [-1, 1]) {
    d.box("metal", [s * (w - 0.025), h, 0.012], [0.05, h * 2, 0.024], STEEL);
  }
  d.box("metal", [0, 0.025, 0.012], [w * 2 - 0.1, 0.05, 0.024], STEEL);
  d.box("metal", [0, h * 2 - 0.035, 0.012], [w * 2 - 0.1, 0.07, 0.024], STEEL);
  d.rod(
    "metal",
    [-w + 0.06, h * 2 - 0.03, 0.05],
    [w - 0.06, h * 2 - 0.03, 0.05],
    0.009,
    BRASS,
  );
  for (const s of [-1, 1]) {
    d.rod(
      "metal",
      [s * (w - 0.07), h * 2 - 0.03, 0.02],
      [s * (w - 0.07), h * 2 - 0.03, 0.05],
      0.006,
      BRASS,
    );
  }
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 2 - 0.1, h * 2 - 0.12),
    new THREE.MeshStandardMaterial({
      color: 0x3a2a1c,
      transparent: true,
      opacity: 0.16,
      roughness: 0.05,
      depthWrite: false,
    }),
  );
  glass.position.set(0, h - 0.01, 0.014);
  door.add(d.build(), glass);
  const light = new THREE.PointLight(0xffa850, 0, 0.9, 1.4);
  light.position.set(ox, oy + 0.12, -0.16);
  group.add(door, light);

  // Blue flames, in a ring.
  const tongues = 40;
  const fire = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.0065, 0.026, 7).translate(0, 0.013, 0),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.25, 0.65, 2.6),
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    tongues,
  );
  fire.frustumCulled = false;
  group.add(fire);
  const lies = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const about = new THREE.Euler();
  return {
    group,
    flame(much, time) {
      fire.visible = much > 0.02;
      for (let k = 0; k < tongues; k++) {
        const a = (k / tongues) * Math.PI * 2;
        const tall =
          (0.35 + 1.1 * much) * (1 + 0.22 * Math.sin(time * 31 + k * 2.3));
        // They lean out, as the pan is in the way.
        turn.setFromEuler(about.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9));
        lies.compose(
          new THREE.Vector3(Math.cos(a) * 0.088, -0.021, Math.sin(a) * 0.088),
          turn,
          new THREE.Vector3(1, tall, 1),
        );
        fire.setMatrixAt(k, lies);
      }
      fire.instanceMatrix.needsUpdate = true;
    },
    oven(open, lit) {
      door.rotation.x = open * 1.5;
      light.intensity = lit * 1.1;
    },
  };
}
