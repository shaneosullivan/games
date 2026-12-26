import {always, t} from "../core/words";
import * as THREE from "three";
import {PLACE, SHOP, STAND} from "../config";
import {Bucket} from "./bucket";
import {INK} from "./ink";
import {Suds} from "./suds";
import {Kit} from "../render/kit";
import {painted} from "../render/painted";

function canvas(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** One with writing on, which is done again if the language is changed. */
function sign(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const tex = canvas(w, h, () => {});
  always(() => {
    draw((tex.image as HTMLCanvasElement).getContext("2d")!);
    tex.needsUpdate = true;
  });
  return tex;
}

/** Red, white, blue, white, on the slant. Goes round without a join. */
const stripes = (): THREE.CanvasTexture => {
  const tex = canvas(256, 256, g => {
    g.fillStyle = "#fbfbf7";
    g.fillRect(0, 0, 256, 256);
    ["#1d6fd0", "#e5222e"].forEach((colour, i) => {
      g.fillStyle = colour;
      for (const up of [-256, 0, 256]) {
        const y = i * 128 + up;
        g.beginPath();
        g.moveTo(0, y + 128);
        g.lineTo(256, y - 128);
        g.lineTo(256, y - 64);
        g.lineTo(0, y + 192);
        g.fill();
      }
    });
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
};

const paw = (
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
): void => {
  g.beginPath();
  g.ellipse(x, y + r * 0.35, r * 0.62, r * 0.5, 0, 0, 7);
  g.fill();
  for (const [dx, dy] of [
    [-0.72, -0.2],
    [-0.27, -0.62],
    [0.27, -0.62],
    [0.72, -0.2],
  ]) {
    g.beginPath();
    g.ellipse(x + dx * r, y + dy * r, r * 0.22, r * 0.29, dx * 0.4, 0, 7);
    g.fill();
  }
};

/** The whole building, inside and out. */
export class Shop {
  readonly group = new THREE.Group();
  private readonly poles: Array<THREE.Texture> = [];
  private readonly door = new THREE.Group();
  /** Six frames on the wall, for photographs. */
  private readonly frames: Array<THREE.Mesh> = [];
  /** What is in a frame with no photograph. */
  private readonly empty = canvas(128, 96, g => {
    g.fillStyle = "#cdeefb";
    g.fillRect(0, 0, 128, 96);
    g.fillStyle = "#8fd3ee";
    paw(g, 64, 50, 26);
  });
  /** Slid up or down to be over the dog. Its spray comes out at nought. */
  readonly shower = new THREE.Group();
  /** The ceiling, which is not there when it is being looked down through. */
  readonly roof = new THREE.Group();
  readonly suds = new Suds();
  readonly bucket = new Bucket();
  /** The round tops the dog stands on, which turn with it. */
  readonly tops = {} as Record<keyof typeof PLACE, THREE.Group>;
  /** What holds each of them up, and the glass ones for looking up through. */
  private readonly stands: Partial<Record<keyof typeof PLACE, THREE.Group>> =
    {};
  private readonly glass = new THREE.Group();
  /** For small dogs to stand on in the bath. One unit high, and stretched. */
  private step = new THREE.Group();

  constructor() {
    this.room();
    this.bath();
    this.drying();
    this.cutting();
    this.dressing();
    this.outside();
    this.glazing();
  }

  /** A table the same shape, but you can see a tummy through it. */
  private glazing(): void {
    const pane = (opacity: number): THREE.Material =>
      new THREE.MeshBasicMaterial({
        color: 0xd8f4ff,
        transparent: true,
        opacity,
        depthWrite: false,
      });
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.022, 10, 60),
      pane(0.55),
    );
    const top = new THREE.Mesh(new THREE.CircleGeometry(0.85, 60), pane(0.05));
    rim.rotation.x = Math.PI / 2;
    // It is only ever seen from underneath.
    top.rotation.x = Math.PI / 2;
    this.glass.add(rim, top);
    this.glass.visible = false;
    this.group.add(this.glass);
  }

  /** Puts the step in the bath, so high; or takes it out. */
  raise(high: number): void {
    this.step.visible = high > 0.005;
    this.step.scale.y = Math.max(0.01, high);
  }

  /** `id` is the table being looked up through, if one is. */
  lookUnder(id: keyof typeof PLACE | null): void {
    this.glass.visible = id !== null;
    if (id) {
      this.glass.position.set(PLACE[id], STAND[id] - 0.03, 0);
    }
    for (const key of Object.keys(this.tops) as Array<keyof typeof PLACE>) {
      this.tops[key].visible = key !== id;
      const stand = this.stands[key];
      if (stand) {
        stand.visible = key !== id;
      }
    }
  }

  private room(): void {
    const {half, back, front, high} = SHOP;
    const k = new Kit();
    // Plain and bright: the dog is what there is to look at.
    k.of("flat");
    k.box([0, high / 2, back - 0.05], [half * 2, high, 0.1], INK.wall, 0);
    k.box([0, 0.42, back + 0.01], [half * 2, 0.84, 0.05], INK.wallDark, 0);
    k.of("paint");
    for (const s of [-1, 1]) {
      const z = (back + front) / 2;
      k.box([s * half, high / 2, z], [0.1, high, front - back], INK.wall, 0);
    }
    k.box([0, 0.86, back + 0.03], [half * 2, 0.06, 0.08], INK.white, 0.01);
    this.group.add(k.build());
    const roof = new Kit().of("paint");
    roof.box([0, high + 0.05, 1.2], [half * 2, 0.1, front - back], 0xe8f6fc, 0);
    this.roof.add(roof.build());
    this.group.add(this.roof);

    const tiles = canvas(128, 128, g => {
      g.fillStyle = "#e9f5fb";
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = "#4fb6e3";
      g.fillRect(0, 0, 64, 64);
      g.fillRect(64, 64, 64, 64);
    });
    tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
    tiles.repeat.set(half * 1.25, (front - back) * 0.62);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(half * 2, front - back),
      painted(new THREE.MeshLambertMaterial({map: tiles}), 2),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.z = (front + back) / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    // Barber's stripes all along the top of the wall.
    const band = stripes();
    band.repeat.set(40, 1);
    this.poles.push(band);
    const trim = new THREE.Mesh(
      new THREE.PlaneGeometry(half * 2, 0.2),
      new THREE.MeshBasicMaterial({map: band}),
    );
    trim.position.set(0, high - 0.12, back + 0.03);
    this.group.add(trim);

    // In the gaps between one station and the next.
    [
      [-4.55, 2.4],
      [-3.95, 1.95],
      [-0.33, 2.35],
      [0.33, 1.95],
      [4.4, 1.85],
      [4.4, 2.5],
    ].forEach(([x, y], i) => {
      const f = new Kit();
      f.box(
        [0, 0, 0],
        [0.56, 0.46, 0.05],
        [INK.yellow, INK.pink, INK.white][i % 3],
        0.02,
      );
      const frame = f.build();
      frame.position.set(x, y, back + 0.05);
      const picture = new THREE.Mesh(
        new THREE.PlaneGeometry(0.46, 0.345),
        new THREE.MeshBasicMaterial({map: this.empty}),
      );
      picture.position.z = 0.03;
      frame.add(picture);
      this.frames.push(picture);
      this.group.add(frame);
    });
  }

  /** Hangs a photograph, newest first. */
  hang(photos: ReadonlyArray<string>): void {
    // The middle ones first: they are the ones that show.
    const order = [2, 3, 1, 4, 0, 5];
    order.forEach((at, i) => {
      const mat = this.frames[at].material as THREE.MeshBasicMaterial;
      const src = photos[i];
      mat.userData.src = src;
      if (!src) {
        mat.map = this.empty;
        return;
      }
      new THREE.TextureLoader().load(src, tex => {
        tex.colorSpace = THREE.SRGBColorSpace;
        // They do not always come in the order they were asked for.
        if (mat.userData.src !== src) {
          tex.dispose();
          return;
        }
        if (mat.map !== this.empty) {
          mat.map?.dispose();
        }
        mat.map = tex;
        mat.needsUpdate = true;
      });
    });
  }

  private pole(x: number, y: number, z: number, long: number): void {
    const k = new Kit().of("shiny");
    for (const s of [-1, 1]) {
      const end = s * (long / 2);
      k.box([0, end + s * 0.03, -0.09], [0.46, 0.07, 0.03], INK.steel, 0.01);
      k.tube([0, end + s * 0.025, 0], 0.155, 0.06, INK.steelDark);
      k.ball([0, end + s * 0.055, 0], [0.13, 0.13, 0.13], 0xe9edf0);
      for (const q of [-0.19, 0.19]) {
        k.ball([q, end + s * 0.03, -0.075], 0.014, INK.slate);
      }
    }
    const pole = k.build();
    const tex = stripes();
    tex.repeat.set(1, long * 1.35);
    this.poles.push(tex);
    pole.add(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, long, 32, 1, true),
        new THREE.MeshBasicMaterial({map: tex}),
      ),
    );
    pole.position.set(x, y, z);
    this.group.add(pole);
  }

  /** A big flat pane of light blue, with the light catching it on the slant. */
  private mirror(x: number, y: number, w: number, h: number): void {
    const {back} = SHOP;
    const tex = canvas(256, 256, g => {
      g.fillStyle = "#6fd6f9";
      g.fillRect(0, 0, 256, 256);
      const slant = (at: number, wide: number, colour: string): void => {
        g.fillStyle = colour;
        g.beginPath();
        g.moveTo(at, 256);
        g.lineTo(at + 150, 0);
        g.lineTo(at + 150 + wide, 0);
        g.lineTo(at + wide, 256);
        g.fill();
      };
      slant(-40, 90, "#93e2fc");
      slant(76, 26, "#93e2fc");
      slant(150, 6, "#d2f4ff");
      slant(166, 6, "#d2f4ff");
    });
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({map: tex}),
    );
    glass.position.set(x, y, back + 0.05);
    this.group.add(glass);
    const k = new Kit().of("shiny");
    for (const s of [-1, 1]) {
      k.box(
        [x + s * (w / 2 + 0.03), y, back + 0.05],
        [0.07, h + 0.13, 0.07],
        INK.frame,
      );
      k.box(
        [x, y + s * (h / 2 + 0.03), back + 0.05],
        [w + 0.13, 0.07, 0.07],
        INK.frame,
      );
    }
    k.of("flat");
    const bulbs = Math.round(h / 0.3);
    for (let i = 0; i < bulbs; i++) {
      for (const s of [-1, 1]) {
        const up = y - h / 2 + ((i + 0.5) * h) / bulbs;
        k.ball([x + s * (w / 2 + 0.03), up, back + 0.11], 0.042, 0xfff3c4);
      }
    }
    this.group.add(k.build());
  }

  private bottle(
    k: Kit,
    x: number,
    y: number,
    z: number,
    hex: number,
    tall = 0.2,
  ): void {
    k.tube([x, y + tall / 2, z], 0.05, tall, hex, 0.046);
    k.tube([x, y + tall + 0.02, z], 0.022, 0.05, INK.white);
    k.box(
      [x + 0.018, y + tall + 0.055, z],
      [0.075, 0.025, 0.03],
      INK.white,
      0.008,
    );
  }

  /** Blue water, with the combs and the scissors standing in it. */
  private jar(k: Kit, x: number, y: number, z: number): void {
    k.of("shiny");
    k.tube([x, y + 0.03, z], 0.105, 0.06, INK.counter);
    k.tube([x, y + 0.22, z], 0.088, 0.33, 0x55c3ee);
    k.tube([x, y + 0.4, z], 0.1, 0.045, INK.blue);
    k.ball([x, y + 0.45, z], 0.028, INK.blue);
    k.box(
      [x - 0.03, y + 0.24, z + 0.085],
      [0.028, 0.2, 0.012],
      0x1b7fb8,
      0.004,
      0.12,
    );
    k.box(
      [x + 0.035, y + 0.23, z + 0.085],
      [0.016, 0.2, 0.012],
      0xeaf8ff,
      0.004,
      -0.2,
    );
  }

  private counter(x: number, w: number): void {
    const z = SHOP.back + 0.26;
    const k = new Kit();
    k.box([x, 0.46, z], [w, 0.86, 0.44], INK.counter, 0.02);
    k.box([x, 0.92, z + 0.02], [w + 0.1, 0.06, 0.52], INK.white, 0.02);
    for (let i = 0; i < 4; i++) {
      const at = x - w / 2 + ((i + 0.5) * w) / 4;
      k.box([at, 0.5, z + 0.225], [w / 4 - 0.05, 0.6, 0.02], 0x2079c6, 0.02);
      k.of("metal").ball([at, 0.66, z + 0.25], 0.022, INK.steel);
      k.of("paint");
    }
    this.group.add(k.build());
  }

  private top(id: keyof typeof PLACE, build: (k: Kit) => void): void {
    const k = new Kit();
    build(k);
    const top = k.build();
    top.position.set(PLACE[id], STAND[id], 0);
    this.tops[id] = top;
    this.group.add(top);
  }

  private stand(id: keyof typeof PLACE, k: Kit): void {
    const stand = k.build();
    this.stands[id] = stand;
    this.group.add(stand);
  }

  private bath(): void {
    const x = PLACE.bath;
    const {back, table} = SHOP;
    const k = new Kit();
    // Tiles behind it, with a wavy top like the sea.
    k.of("flat");
    for (let i = 0; i < 12; i++) {
      for (let j = 0; j < 7; j++) {
        const at = x - 1.375 + i * 0.25;
        k.box(
          [at, 1.02 + j * 0.25, back + 0.03],
          [0.235, 0.235, 0.03],
          (i + j) % 3 === 0
            ? 0x8fe3fb
            : (i * 5 + j) % 4 === 0
              ? 0xd5f5ff
              : 0xb4ecfd,
          0.012,
        );
      }
    }
    k.of("metal");
    // The rail the shower slides up and down, and the taps.
    k.tube([x + 0.62, 2.1, back + 0.14], 0.024, 2.1, INK.steel);
    for (const s of [-1, 1]) {
      const tap = x + 0.62 + s * 0.13;
      k.tube([tap, 1.22, back + 0.1], 0.03, 0.12, INK.steel, 0.03, [
        Math.PI / 2,
        0,
      ]);
      k.ball([tap, 1.22, back + 0.18], 0.05, s < 0 ? INK.red : INK.blue);
    }
    k.of("paint");
    k.box([x - 0.85, 1.62, back + 0.16], [0.95, 0.045, 0.26], INK.white, 0.012);
    this.bottle(k, x - 1.18, 1.64, back + 0.16, 0xff8ac0);
    this.bottle(k, x - 1.02, 1.64, back + 0.16, 0x7ad15a, 0.16);
    this.bottle(k, x - 0.86, 1.64, back + 0.16, 0xffb53a, 0.22);
    // A rubber duck.
    k.of("shiny");
    k.ball([x - 0.58, 1.7, back + 0.17], [0.085, 0.062, 0.062], 0xffd83a);
    k.ball([x - 0.52, 1.785, back + 0.17], 0.05, 0xffd83a);
    k.ball([x - 0.468, 1.78, back + 0.18], [0.028, 0.012, 0.022], 0xff8a1e);
    k.ball([x - 0.495, 1.8, back + 0.212], 0.008, 0x111111);

    // The tub: low at the sides, or all there was to see would be ears.
    const side = new THREE.LatheGeometry(
      [
        [0.5, 0.1],
        [0.86, 0.22],
        [1.0, 0.66],
        [1.06, 1.03],
        [1.12, 1.05],
        [1.115, 1.09],
        [1.03, 1.09],
        [0.97, 1.0],
        [0.9, 0.84],
        [0.001, 0.83],
      ].map(([r, y]) => new THREE.Vector2(r, y * table * 1.05)),
      48,
    );
    side.scale(1, 1, 0.72);
    side.computeVertexNormals();
    side.translate(x, 0, 0);
    k.of("shiny").add(side, INK.white);
    k.of("metal");
    for (const [sx, sz] of [
      [-0.55, 0.36],
      [0.55, 0.36],
      [-0.55, -0.36],
      [0.55, -0.36],
    ]) {
      k.ball([x + sx, 0.08, sz], [0.08, 0.09, 0.08], INK.yellow);
    }
    this.group.add(k.build());

    const water = new THREE.Mesh(
      new THREE.CircleGeometry(1, 48),
      new THREE.MeshStandardMaterial({
        color: 0x5fcdf2,
        transparent: true,
        opacity: 0.6,
        roughness: 0.12,
      }),
    );
    water.rotation.x = -Math.PI / 2;
    water.scale.set(0.985, 0.985 * 0.72, 1);
    water.position.set(x, table + 0.04, 0);
    water.receiveShadow = true;
    this.group.add(water);
    this.suds.mesh.position.set(x, table + 0.04, 0);
    this.bucket.group.position.set(x, 0, 0.05);
    this.group.add(this.suds.mesh, this.bucket.group);
    this.top("bath", t => t.tube([0, -0.012, 0], 0.5, 0.02, 0x9adff5));
    const s = new Kit().of("paint");
    s.tube([0, 0.5, 0], 0.4, 1, INK.yellow, 0.36);
    this.step = s.build();
    this.step.position.set(x, STAND.bath, 0);
    this.raise(0);
    this.group.add(this.step);

    // A great big shower head on an arm, over whoever is in the bath.
    const h = new Kit().of("metal");
    const reach = -back - 0.14 - 0.12;
    h.tube([0.62, 0.09, back + 0.14], 0.042, 0.12, INK.steelDark);
    h.tube([0.31, 0.09, back + 0.14], 0.02, 0.62, INK.steel, 0.02, [
      0,
      Math.PI / 2,
    ]);
    h.ball([0, 0.09, back + 0.14], 0.028, INK.steel);
    h.tube([0, 0.09, back + 0.14 + reach / 2], 0.02, reach, INK.steel, 0.02, [
      Math.PI / 2,
      0,
    ]);
    h.ball([0, 0.09, -0.12], 0.03, INK.steel);
    h.tube([0, 0.055, -0.12], 0.05, 0.06, INK.steel, 0.025);
    h.tube([0, 0.012, -0.12], 0.25, 0.05, INK.steel, 0.2);
    h.tube([0, -0.016, -0.12], 0.23, 0.012, INK.slate);
    this.shower.add(h.build());
    this.shower.position.set(x, 2.2, 0);
    this.group.add(this.shower);
  }

  private drying(): void {
    const x = PLACE.dry;
    const {back} = SHOP;
    const wall = [Math.PI / 2, 0] as const;
    const k = new Kit();
    k.of("shiny").tube(
      [x, 2.0, back + 0.04],
      0.88,
      0.05,
      INK.yellow,
      0.88,
      wall,
    );
    k.of("flat");
    k.tube([x, 2.0, back + 0.07], 0.79, 0.02, INK.glass, 0.79, wall);
    k.box(
      [x - 0.2, 2.1, back + 0.09],
      [0.12, 1.0, 0.01],
      INK.glassPale,
      0,
      -0.6,
    );
    k.box(
      [x + 0.06, 2.02, back + 0.09],
      [0.04, 1.0, 0.01],
      INK.glassPale,
      0,
      -0.6,
    );
    k.of("paint");
    const z = back + 0.3;
    // Towels, rolled up in a heap.
    [
      [-0.98, 1.05, INK.pink],
      [-0.76, 1.05, INK.white],
      [-0.54, 1.05, INK.yellow],
      [-0.87, 1.24, INK.glassPale],
      [-0.65, 1.24, INK.red],
    ].forEach(([dx, y, hex]) => {
      k.tube([x + dx, y, z], 0.105, 0.34, hex, 0.105, wall);
      k.tube([x + dx, y, z + 0.171], 0.045, 0.004, INK.wallDark, 0.045, wall);
    });
    // Brushes in a pot, and a dryer on its stand.
    k.tube([x + 0.55, 1.06, z], 0.1, 0.22, INK.red, 0.12);
    for (const [dx, tip, hex] of [
      [-0.05, 0.16, INK.pink],
      [0.01, -0.03, INK.yellow],
      [0.06, -0.22, INK.white],
    ]) {
      k.box(
        [x + 0.55 + dx * 1.6, 1.27, z],
        [0.035, 0.3, 0.03],
        INK.wood,
        0.01,
        tip,
      );
      k.box(
        [x + 0.55 + dx * 2.6, 1.42, z],
        [0.075, 0.17, 0.05],
        hex,
        0.02,
        tip,
      );
    }
    k.of("shiny");
    k.tube([x + 0.98, 0.97, z], 0.12, 0.04, INK.slate);
    k.tube([x + 0.98, 1.07, z], 0.03, 0.2, INK.slate);
    k.ball([x + 1.0, 1.25, z], 0.125, INK.white);
    k.tube([x + 0.82, 1.26, z], 0.07, 0.24, INK.white, 0.055, [0, Math.PI / 2]);
    k.box([x + 1.05, 1.1, z + 0.02], [0.07, 0.22, 0.07], INK.steel, 0.02, 0.2);
    this.group.add(k.build());
    this.counter(x, 2.5);
    const s = new Kit();
    s.tube([x, 0.38, 0], 0.4, 0.74, INK.glassPale, 0.56);
    s.of("metal").ring([x, 0.05, 0], 0.42, 0.04, INK.yellow, Math.PI / 2);
    this.stand("dry", s);
    // A thick soft towel on top.
    this.top("dry", t => {
      t.tube([0, -0.05, 0], 0.84, 0.09, INK.white);
      t.tube([0, -0.012, 0], 0.76, 0.024, INK.yellow);
    });
  }

  private cutting(): void {
    const x = PLACE.cut;
    const {back} = SHOP;
    this.mirror(x, 1.92, 2.3, 1.5);
    this.counter(x, 2.7);
    this.pole(x + 1.62, 1.95, back + 0.22, 0.95);
    const k = new Kit();
    const z = back + 0.3;
    this.jar(k, x + 1.12, 0.95, z);
    k.of("paint");
    [0xf0232b, 0xff7a12, 0xffd90f, 0x2fb83a, 0x1f7cf2, 0xa23be0].forEach(
      (hex, i) => {
        const at = x - 1.2 + i * 0.13;
        k.tube([at, 1.05, z], 0.045, 0.2, hex);
        k.tube([at, 1.165, z], 0.045, 0.04, INK.steel, 0.022);
        k.tube([at, 1.2, z], 0.014, 0.04, INK.white);
      },
    );
    // The table goes up and down on an oily pole, as a barber's chair does.
    this.group.add(k.build());
    const s = new Kit().of("metal");
    s.tube([x, 0.03, 0], 0.46, 0.06, INK.steel, 0.42);
    s.tube([x, 0.4, 0], 0.09, 0.75, INK.steel);
    s.tube([x, 0.24, 0], 0.14, 0.36, INK.steelDark);
    this.stand("cut", s);
    this.top("cut", t => {
      t.tube([0, -0.03, 0], 0.86, 0.06, INK.slate);
      t.of("metal").ring([0, -0.035, 0], 0.87, 0.032, INK.steel, Math.PI / 2);
    });
  }

  private dressing(): void {
    const x = PLACE.dress;
    const {back} = SHOP;
    const k = new Kit();
    // A heart to look at itself in.
    const heart = new THREE.Shape();
    heart.moveTo(0, -0.62);
    heart.bezierCurveTo(-0.95, 0, -0.75, 0.68, -0.32, 0.62);
    heart.bezierCurveTo(-0.12, 0.6, 0, 0.42, 0, 0.3);
    heart.bezierCurveTo(0, 0.42, 0.12, 0.6, 0.32, 0.62);
    heart.bezierCurveTo(0.75, 0.68, 0.95, 0, 0, -0.62);
    for (const [size, z, hex] of [
      [1.32, 0.02, INK.pink],
      [1.18, 0.05, INK.glass],
    ]) {
      const geo = new THREE.ExtrudeGeometry(heart, {
        depth: 0.02,
        bevelEnabled: false,
        curveSegments: 24,
      });
      geo.scale(size, size, 1);
      geo.translate(x, 2.05, back + z);
      k.of("flat").add(geo, hex);
    }
    k.box(
      [x - 0.25, 2.18, back + 0.09],
      [0.05, 0.6, 0.01],
      INK.glassPale,
      0,
      -0.6,
    );
    k.box(
      [x - 0.12, 2.1, back + 0.09],
      [0.02, 0.6, 0.01],
      INK.glassPale,
      0,
      -0.6,
    );
    k.of("paint");
    for (const s of [-1, 1]) {
      // Shelves of hats, and a rail with things to wear.
      for (const y of [1.55, 2.1]) {
        k.box(
          [x + s * 1.38, y, back + 0.17],
          [0.62, 0.04, 0.3],
          INK.white,
          0.01,
        );
      }
    }
    k.tube([x - 1.38, 1.68, back + 0.17], 0.17, 0.2, INK.red, 0.02);
    k.ball([x - 1.38, 1.79, back + 0.17], 0.035, INK.white);
    k.tube([x - 1.38, 2.14, back + 0.17], 0.2, 0.025, INK.wood);
    k.ball([x - 1.38, 2.17, back + 0.17], [0.12, 0.12, 0.12], INK.wood);
    k.of("metal").tube(
      [x + 1.38, 2.18, back + 0.17],
      0.1,
      0.12,
      INK.yellow,
      0.13,
    );
    k.of("paint");
    k.box([x + 1.28, 1.66, back + 0.17], [0.22, 0.18, 0.2], INK.pink, 0.02);
    k.box([x + 1.28, 1.76, back + 0.17], [0.24, 0.05, 0.22], INK.yellow, 0.012);
    k.box([x + 1.53, 1.63, back + 0.17], [0.18, 0.12, 0.18], 0x8a5be0, 0.02);
    this.group.add(k.build());
    this.counter(x, 1.7);
    const s = new Kit();
    s.tube([x, 0.36, 0], 0.52, 0.7, INK.pink, 0.46);
    s.of("metal").ring([x, 0.06, 0], 0.54, 0.04, INK.yellow, Math.PI / 2);
    this.stand("dress", s);
    this.top("dress", t => {
      t.tube([0, -0.05, 0], 0.84, 0.1, INK.white);
      t.tube([0, -0.002, 0], 0.78, 0.012, 0xffc7da);
      t.of("metal").ring([0, -0.05, 0], 0.85, 0.028, INK.yellow, Math.PI / 2);
    });
  }

  /** The street, and the front of the shop, which is only ever seen once. */
  private outside(): void {
    const {front} = SHOP;
    const k = new Kit();
    const z = front + 0.12;
    const wall = (x0: number, x1: number, y0: number, y1: number): void => {
      k.box(
        [(x0 + x1) / 2, (y0 + y1) / 2, z],
        [x1 - x0, y1 - y0, 0.24],
        0xffe3b8,
        0,
      );
    };
    // Built round a door and two big windows, so you can see in.
    const [door, w0, w1, sill, lintel, roof] = [
      0.72, 1.15, 3.7, 0.75, 2.35, 4.6,
    ];
    for (const s of [-1, 1]) {
      const side = (a: number, b: number): [number, number] =>
        s > 0 ? [a, b] : [-b, -a];
      wall(...side(door, w0), 0, roof);
      wall(...side(w1, 9.3), 0, roof);
      wall(...side(w0, w1), 0, sill);
      wall(...side(w0, w1), lintel, roof);
      k.box(
        [(s * (w0 + w1)) / 2, sill, z + 0.1],
        [w1 - w0 + 0.2, 0.1, 0.4],
        INK.white,
        0.02,
      );
      k.box([(s * (w0 + w1)) / 2, 1.55, z], [0.06, 1.6, 0.08], INK.white, 0.01);
      // A window box, with flowers in it.
      const at = (s * (w0 + w1)) / 2;
      k.box([at, sill - 0.17, z + 0.3], [2.1, 0.24, 0.26], INK.wood, 0.03);
      for (let i = 0; i < 11; i++) {
        const fx = at - 0.95 + i * 0.19;
        k.ball([fx, sill - 0.02, z + 0.3], [0.11, 0.09, 0.11], 0x4fae4a);
        k.ball(
          [fx, sill + 0.09 + (i % 3) * 0.03, z + 0.36],
          0.05,
          [INK.red, INK.yellow, INK.pink, INK.white][i % 4],
        );
      }
      // A round tree in a pot.
      const tx = s * 5.3;
      k.tube([tx, 0.25, z + 0.7], 0.26, 0.5, INK.red, 0.33);
      k.tube([tx, 0.9, z + 0.7], 0.06, 0.9, 0x8a5a34);
      k.ball([tx, 1.75, z + 0.7], [0.62, 0.66, 0.62], 0x55b04c);
      k.ball([tx + 0.25, 2.1, z + 0.8], 0.36, 0x6cc45c);
    }
    wall(-door, door, 2.45, roof);
    k.box([0, roof + 0.06, z + 0.05], [18.8, 0.2, 0.5], INK.red, 0.04);
    k.box([0, 0.05, z + 0.6], [1.9, 0.1, 0.9], 0xd9c7a8, 0.02);
    // The pavement, the road, and the houses either side.
    k.box([0, -0.05, z + 3.2], [52, 0.1, 6.4], 0xd8d2c4, 0);
    k.box([0, -0.1, z + 12], [52, 0.1, 12], 0x6f7c86, 0);
    for (const [x, w, h, hex] of [
      [-12.2, 5.6, 5.4, 0xf49ab0],
      [12.3, 5.8, 5.1, 0x9ad7a5],
      [-18.2, 6, 4.4, 0x8fc6ef],
      [18.4, 6, 5.8, 0xf6c15f],
    ]) {
      k.box([x, h / 2, z - 1.6], [w, h, 3], hex, 0.02);
      k.box([x, h + 0.1, z - 1.6], [w + 0.2, 0.22, 3.2], INK.white, 0.03);
      for (const dx of [-0.26, 0.26]) {
        for (const up of [0.32, 0.72]) {
          k.box(
            [x + dx * w, h * up, z - 0.08],
            [w * 0.2, h * 0.2, 0.06],
            INK.glassPale,
            0.02,
          );
        }
      }
    }
    this.group.add(k.build());

    // The awning, scalloped along the bottom.
    const cloth = canvas(1024, 256, g => {
      const n = 16;
      for (let i = 0; i < n; i++) {
        g.fillStyle = i % 2 ? "#fbfbf7" : "#e5222e";
        const w = 1024 / n;
        g.fillRect(i * w, 0, w, 220);
        g.beginPath();
        g.arc((i + 0.5) * w, 220, w / 2, 0, Math.PI);
        g.fill();
      }
    });
    const awning = new THREE.Mesh(
      new THREE.PlaneGeometry(8.2, 1.3),
      new THREE.MeshLambertMaterial({
        map: cloth,
        transparent: true,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
      }),
    );
    awning.position.set(0, 2.72, z + 0.62);
    awning.rotation.x = -0.95;
    this.group.add(awning);

    const name = sign(1024, 256, g => {
      g.fillStyle = "#0f8fd0";
      g.beginPath();
      g.roundRect(8, 8, 1008, 240, 60);
      g.fill();
      g.lineWidth = 12;
      g.strokeStyle = "#fbfbf7";
      g.stroke();
      g.fillStyle = "#fbfbf7";
      g.font = "900 176px ui-rounded, 'Arial Rounded MT Bold', system-ui";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(t("PETS"), 512, 138);
      g.fillStyle = "#ffcb3d";
      paw(g, 150, 126, 74);
      paw(g, 874, 126, 74);
    });
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 1.1),
      new THREE.MeshBasicMaterial({map: name, transparent: true}),
    );
    board.position.set(0, 3.82, z + 0.16);
    this.group.add(board);

    const d = new Kit();
    d.box([0.68, 1.2, 0], [1.36, 2.4, 0.08], INK.red, 0.02);
    d.of("flat").box([0.68, 1.5, 0.03], [0.96, 1.3, 0.06], INK.glassPale, 0.04);
    d.of("metal").ball([1.22, 1.1, 0.09], 0.055, INK.yellow);
    this.door.add(d.build());
    const open = sign(256, 128, g => {
      g.fillStyle = "#fbfbf7";
      g.beginPath();
      g.roundRect(4, 4, 248, 120, 26);
      g.fill();
      g.fillStyle = "#e5222e";
      g.font = "900 92px ui-rounded, 'Arial Rounded MT Bold', system-ui";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(t("OPEN"), 128, 68, 220);
    });
    const card = new THREE.Mesh(
      new THREE.PlaneGeometry(0.86, 0.43),
      new THREE.MeshBasicMaterial({map: open, transparent: true}),
    );
    card.position.set(0.68, 1.62, 0.075);
    this.door.add(card);
    this.door.position.set(-0.68, 0, z);
    this.group.add(this.door);
    this.pole(-0.94, 1.5, z + 0.36, 0.8);
    this.pole(0.94, 1.5, z + 0.36, 0.8);
  }

  /** `open` is how far open the door is, from 0 to 1. */
  update(dt: number, open: number): void {
    for (const tex of this.poles) {
      tex.offset.y -= dt * 0.22;
    }
    this.suds.update(dt);
    this.door.rotation.y = open * 1.75;
  }
}
