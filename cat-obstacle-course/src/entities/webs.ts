import * as THREE from "three";
import {CAT, WEB} from "../config";
import {PALETTE as C, surface} from "../render/materials";
import {WEBS, type WebSpot} from "../world/house";
import {Kit} from "../world/kit";

/** Drawn once, and stretched to fit wherever one goes. */
function silk(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 320;
  const g = canvas.getContext("2d");
  if (!g) {
    throw new Error("no 2d context for a web");
  }
  const [cx, cy] = [270, 146];
  const spokes = 14;
  // Out to the edges of the canvas, so that every strand is tied to something.
  const ends = Array.from({length: spokes}, (_, i) => {
    const a = (i / spokes) * Math.PI * 2 + 0.1;
    const [ux, uy] = [Math.cos(a), Math.sin(a)];
    const reach = Math.min(
      (ux > 0 ? 508 - cx : cx - 4) / Math.max(0.001, Math.abs(ux)),
      (uy > 0 ? 316 - cy : cy - 4) / Math.max(0.001, Math.abs(uy)),
    );
    return [ux * reach, uy * reach];
  });
  const strands = new Path2D();
  for (const [x, y] of ends) {
    strands.moveTo(cx, cy);
    strands.lineTo(cx + x, cy + y);
  }
  for (let ring = 1; ring <= 8; ring++) {
    const r = ring / 8.6;
    ends.forEach(([x, y], i) => {
      const [nx, ny] = ends[(i + 1) % spokes];
      strands.moveTo(cx + x * r, cy + y * r);
      // Each hangs in a little toward the middle.
      strands.quadraticCurveTo(
        cx + ((x + nx) / 2) * r * 0.82,
        cy + ((y + ny) / 2) * r * 0.82,
        cx + nx * r,
        cy + ny * r,
      );
    });
  }
  // A dark edge to every strand, or it would be lost against a pale wall:
  // these are meant to be seen in time.
  g.lineCap = "round";
  g.strokeStyle = "rgba(70, 64, 96, 0.55)";
  g.lineWidth = 5;
  g.stroke(strands);
  g.strokeStyle = "#fff";
  g.lineWidth = 2.6;
  g.stroke(strands);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function spider(): THREE.Mesh {
  const k = new Kit();
  k.of("wool").ball(0, 0, 0, 0.25, 0.27, 0.22, 0x4b4066);
  k.ball(0, -0.12, -0.24, 0.17, 0.16, 0.16, 0x5d5080);
  for (const side of [-1, 1]) {
    k.of("gloss").ball(side * 0.075, -0.26, -0.22, 0.07, 0.08, 0.05, C.white);
    k.ball(side * 0.07, -0.3, -0.23, 0.035, 0.045, 0.03, C.ink);
    for (let i = 0; i < 4; i++) {
      const leg = new THREE.TorusGeometry(0.2, 0.024, 5, 10, Math.PI * 0.85);
      leg.rotateZ(side > 0 ? -0.35 : 0.35 + Math.PI * 0.15);
      leg.rotateZ((i - 1.5) * 0.42 * side);
      leg.translate(side * 0.36, 0.1 - i * 0.09, 0.02);
      k.of("wool").add(leg, 0x4b4066);
    }
  }
  return k.mesh(surface());
}

interface Web {
  spot: WebSpot;
  silk: THREE.Mesh;
  spider: THREE.Mesh;
  /** Where the spider sits, when it is not coming to look. */
  home: THREE.Vector3;
  broken: boolean;
  /** From 1 down to 0, once it is. */
  left: number;
  /** Seconds the spider has been running for. */
  ran: number;
}

/** Spiders' webs, each with its spider. */
export class Webs {
  readonly group = new THREE.Group();
  private readonly webs: Array<Web>;
  /** The one that has a cat in it. */
  private full: Web | null = null;

  constructor() {
    const material = new THREE.MeshBasicMaterial({
      map: silk(),
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.webs = WEBS.map((spot, i) => {
      const {x0, x1, d, y} = spot;
      const geo = new THREE.PlaneGeometry(x1 - x0, WEB.tall);
      // Hung from its top edge, so that is what it falls away from.
      geo.translate(0, -WEB.tall / 2, 0);
      const mesh = new THREE.Mesh(geo, material);
      mesh.position.set((x0 + x1) / 2, y + WEB.tall, -d);
      const home = new THREE.Vector3(
        (x0 + x1) / 2 + (i % 2 ? 0.5 : -0.5),
        y + 1.75,
        -d + 0.2,
      );
      const web = {
        spot,
        silk: mesh,
        spider: spider(),
        home,
        broken: false,
        left: 1,
        ran: 0,
      };
      web.spider.position.copy(home);
      this.group.add(mesh, web.spider);
      return web;
    });
  }

  reset(): void {
    this.full = null;
    for (const web of this.webs) {
      web.broken = false;
      web.left = 1;
      web.ran = 0;
      web.spider.visible = true;
      web.spider.scale.setScalar(1);
      web.spider.rotation.set(0, 0, 0);
      web.spider.position.copy(web.home);
    }
  }

  /** Has the cat walked into one? */
  catches(at: THREE.Vector3): boolean {
    const web = this.webs.find(
      ({broken, spot}) =>
        !broken &&
        Math.abs(-at.z - spot.d) < WEB.near &&
        at.x + CAT.half > spot.x0 + WEB.brush &&
        at.x - CAT.half < spot.x1 - WEB.brush &&
        at.y + CAT.height > spot.y &&
        at.y < spot.y + WEB.tall,
    );
    this.full = web ?? null;
    return !!web;
  }

  /** It gives way at last. */
  snap(): void {
    if (this.full) {
      this.full.broken = true;
      this.full = null;
    }
  }

  render(dt: number, time: number): void {
    if (!this.group.visible) {
      return;
    }
    this.webs.forEach((web, i) => {
      if (web.broken) {
        web.left = Math.max(0, web.left - dt * 2.5);
      }
      const caught = web === this.full;
      const shake = caught ? Math.sin(time * WEB.pace) * 0.03 : 0;
      web.silk.visible = web.left > 0;
      web.silk.scale.set(1, Math.max(0.001, web.left) + shake, 1);
      web.silk.rotation.x = Math.sin(time * 1.3 + i) * 0.015 + shake;
      // Up and down on its thread; and right up out of the way of a cat.
      if (web.broken) {
        this.flee(web, dt);
        return;
      }
      const up = caught ? 0.75 : Math.sin(time * 0.9 + i) * 0.18;
      const want = web.home.y + up;
      web.spider.position.y +=
        (want - web.spider.position.y) * (1 - Math.exp(-4 * dt));
      web.spider.rotation.z = Math.sin(time * 1.7 + i * 2) * 0.12 + shake * 4;
    });
  }

  /** Down onto the floor, off to the wall, and gone. */
  private flee(web: Web, dt: number): void {
    const {spider, spot, home} = web;
    if (!spider.visible) {
      return;
    }
    web.ran += dt;
    const p = spider.position;
    const {x0, x1} = spot;
    const wall = Math.abs(x0) > Math.abs(x1) ? x0 : x1;
    const way = Math.sign(wall - home.x);
    const floor = spot.y + 0.3;
    if (p.y > floor && web.ran < 0.6) {
      p.y = Math.max(floor, p.y - dt * 9);
      return;
    }
    p.y = floor + Math.abs(Math.sin(web.ran * 24)) * 0.1;
    p.x += way * WEB.flees * dt;
    // Legs everywhere.
    spider.rotation.set(0, way * 1.1, Math.sin(web.ran * 38) * 0.22);
    const left = (wall - p.x) * way;
    spider.scale.setScalar(Math.max(0.001, Math.min(1, left * 2)));
    spider.visible = left > 0;
  }
}
