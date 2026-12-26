import {t as words} from "../core/words";
import * as THREE from "three";
import {REMOTE, SCREEN, UPSTAIRS} from "../world/house";

const W = 512;
const H = 288;
/** Pictures a second. A cartoon needs no more, and each is a fresh texture
 *  for the tablet to swallow. */
const RATE = 12;

type Channel = (g: CanvasRenderingContext2D, t: number) => void;

const fish = (
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  colour: string,
): void => {
  g.fillStyle = colour;
  g.beginPath();
  g.ellipse(x, y, size, size * 0.58, 0, 0, 7);
  g.moveTo(x - size * 0.8, y);
  g.lineTo(x - size * 1.6, y - size * 0.55);
  g.lineTo(x - size * 1.6, y + size * 0.55);
  g.fill();
  g.fillStyle = "#fff";
  g.beginPath();
  g.arc(x + size * 0.5, y - size * 0.12, size * 0.2, 0, 7);
  g.fill();
  g.fillStyle = "#222";
  g.beginPath();
  g.arc(x + size * 0.55, y - size * 0.12, size * 0.1, 0, 7);
  g.fill();
};

/** What is on. All of it is for cats. */
const CHANNELS: ReadonlyArray<Channel> = [
  // Fish. Just fish.
  (g, t) => {
    const sea = g.createLinearGradient(0, 0, 0, H);
    sea.addColorStop(0, "#53c7ee");
    sea.addColorStop(1, "#12559c");
    g.fillStyle = sea;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = "#2f9e63";
    g.lineWidth = 11;
    g.lineCap = "round";
    for (let i = 0; i < 7; i++) {
      const x = 30 + i * 76;
      const sway = Math.sin(t * 1.6 + i) * 16;
      g.beginPath();
      g.moveTo(x, H);
      g.quadraticCurveTo(x - sway, H - 45, x + sway, H - 70 - (i % 3) * 22);
      g.stroke();
    }
    ["#ff8a2b", "#ffd23d", "#ff6f91", "#c78bff", "#ff8a2b"].forEach((c, i) => {
      const x = ((t * (50 + i * 17) + i * 137) % (W + 180)) - 90;
      fish(
        g,
        x,
        48 + i * 43 + Math.sin(t * 2 + i * 2) * 9,
        26 + (i % 3) * 9,
        c,
      );
    });
  },
  // A bird that will not hold still.
  (g, t) => {
    g.fillStyle = "#a5e0ff";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#ffe27a";
    g.beginPath();
    g.arc(430, 58, 32, 0, 7);
    g.fill();
    g.fillStyle = "#7ccf6b";
    g.beginPath();
    g.ellipse(120, H + 40, 260, 110, 0, 0, 7);
    g.ellipse(430, H + 50, 240, 100, 0, 0, 7);
    g.fill();
    const hop = Math.abs(Math.sin(t * 4)) * 46;
    const x = W / 2 + Math.sin(t * 0.9) * 150;
    const y = 190 - hop;
    const way = Math.cos(t * 0.9) > 0 ? 1 : -1;
    g.fillStyle = "#e8483b";
    g.beginPath();
    g.ellipse(x, y, 40, 34, 0, 0, 7);
    g.ellipse(x + way * 28, y - 30, 23, 22, 0, 0, 7);
    g.ellipse(x - way * 46, y - 5, 26, 9, way * -0.4, 0, 7);
    g.fill();
    g.fillStyle = "#ffb62e";
    g.beginPath();
    g.moveTo(x + way * 48, y - 38);
    g.lineTo(x + way * 72, y - 29);
    g.lineTo(x + way * 48, y - 21);
    g.fill();
    g.fillStyle = "#222";
    g.beginPath();
    g.arc(x + way * 34, y - 35, 4.5, 0, 7);
    g.fill();
  },
  // The news.
  (g, t) => {
    g.fillStyle = "#28407c";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#3c5aa8";
    for (let i = 0; i < 9; i++) {
      g.fillRect(((i * 70 + t * 22) % 630) - 70, 0, 26, H);
    }
    g.fillStyle = "#8f8a94";
    g.beginPath();
    g.ellipse(256, 252, 92, 74, 0, 0, 7);
    g.ellipse(256, 140, 66, 58, 0, 0, 7);
    g.moveTo(196, 122);
    g.lineTo(202, 52);
    g.lineTo(246, 90);
    g.moveTo(316, 122);
    g.lineTo(310, 52);
    g.lineTo(266, 90);
    g.fill();
    g.fillStyle = "#fff";
    g.beginPath();
    g.ellipse(256, 163, 32, 23, 0, 0, 7);
    g.fill();
    const blink = t % 3 < 0.16 ? 1.5 : 13;
    for (const x of [230, 282]) {
      g.fillStyle = "#c9ee62";
      g.beginPath();
      g.ellipse(x, 132, 12, blink, 0, 0, 7);
      g.fill();
      g.fillStyle = "#222";
      g.beginPath();
      g.ellipse(x, 132, 4, blink * 0.8, 0, 0, 7);
      g.fill();
    }
    g.fillStyle = "#e0707a";
    g.beginPath();
    g.ellipse(256, 153, 7, 5, 0, 0, 7);
    g.fill();
    g.fillStyle = "#5b2230";
    g.beginPath();
    g.ellipse(256, 171, 9, 2 + Math.abs(Math.sin(t * 9)) * 7, 0, 0, 7);
    g.fill();
    g.fillStyle = "#d92f2f";
    g.beginPath();
    g.moveTo(256, 206);
    g.lineTo(270, 252);
    g.lineTo(242, 252);
    g.fill();
    g.fillRect(0, 238, W, 50);
    g.fillStyle = "#fff";
    g.font = "bold 28px system-ui, sans-serif";
    g.textAlign = "center";
    g.fillText(words("MEWS AT TEN"), W / 2, 273);
  },
];

/** The big television. Tread on the remote and it turns over. */
export class Television {
  readonly group = new THREE.Group();
  /** Called when it changes channel. */
  onClick: () => void = () => {};

  private readonly canvas = document.createElement("canvas");
  private readonly picture: THREE.CanvasTexture;
  private channel = 0;
  private shown = -1;
  /** When it was last turned over, for the moment of fuzz in between. */
  private since = 9;
  private trodden = false;

  constructor() {
    this.canvas.width = W;
    this.canvas.height = H;
    this.picture = new THREE.CanvasTexture(this.canvas);
    this.picture.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(SCREEN.w, SCREEN.h),
      new THREE.MeshBasicMaterial({map: this.picture, toneMapped: false}),
    );
    // Facing back the way the cat has come from.
    screen.position.set(SCREEN.x, UPSTAIRS + SCREEN.y, -SCREEN.d);
    this.group.add(screen);
  }

  reset(): void {
    this.channel = 0;
    this.trodden = false;
  }

  update(dt: number, cat: THREE.Vector3, grounded: boolean): void {
    this.since += dt;
    const on =
      grounded &&
      cat.y < UPSTAIRS + 0.5 &&
      Math.abs(cat.x - REMOTE.x) < REMOTE.w / 2 + 0.3 &&
      Math.abs(cat.z + REMOTE.d) < REMOTE.long / 2 + 0.3;
    if (on && !this.trodden) {
      this.channel = (this.channel + 1) % CHANNELS.length;
      this.since = 0;
      this.onClick();
    }
    this.trodden = on;
  }

  render(time: number, catD: number): void {
    this.group.visible = Math.abs(SCREEN.d - catD) < 30;
    const frame = Math.floor(time * RATE);
    if (!this.group.visible || frame === this.shown) {
      return;
    }
    this.shown = frame;
    const g = this.canvas.getContext("2d");
    if (!g) {
      return;
    }
    if (this.since < 0.3) {
      for (let i = 0; i < 900; i++) {
        const v = Math.floor(Math.random() * 255);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(Math.random() * W, Math.random() * H, 22, 9);
      }
    } else {
      CHANNELS[this.channel](g, time);
    }
    this.picture.needsUpdate = true;
  }
}
