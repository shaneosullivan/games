import * as THREE from "three";
import {ROADS, STREET} from "../config";
import {MeshBuilder, UP, sendPicture} from "../render/builder";
import {dress, townMaterial, townPaint} from "../render/lit";
import {MapData, heightAt} from "./mapData";
import {stems} from "./stems";
import {Streets} from "./streets";

// What stands in the street or is painted on it: zebra crossings with their
// beacons, traffic lights, stop and yield signs, bus stops, lamps. Each is
// where the map has one; which way it faces is taken from the road it is on.

interface Spot {
  /** The road's direction there, and its half-width. */
  tx: number;
  tz: number;
  half: number;
}

export function buildStreet(map: MapData, streets: Streets): THREE.Group {
  const group = new THREE.Group();
  const paint = new MeshBuilder({castShadow: false});
  paint.bare(0.8);
  const metal = new MeshBuilder();
  const plates = new MeshBuilder({cell: Infinity});
  const {roads, ground} = map;

  const roadAt = (x: number, z: number): Spot | null => {
    let best: (Spot & {d: number; score: number}) | null = null;
    for (let i = 0; i < roads.count; i++) {
      const kind = roads.meta.kind[i];
      if (kind >= ROADS.gradeBelowKind) {
        continue;
      }
      const start = roads.starts[i];
      for (let k = 0; k + 1 < roads.counts[i]; k++) {
        const ax = roads.coords[(start + k) * 2];
        const az = roads.coords[(start + k) * 2 + 1];
        const bx = roads.coords[(start + k + 1) * 2];
        const bz = roads.coords[(start + k + 1) * 2 + 1];
        const len2 = (bx - ax) ** 2 + (bz - az) ** 2;
        if (len2 < 0.01) {
          continue;
        }
        const t = THREE.MathUtils.clamp(
          ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / len2,
          0,
          1,
        );
        const d = Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z);
        // On the road counts as on it, however exactly: where two meet, the
        // bigger road is the one a crossing or a sign belongs to, and not
        // the lane or the footway that happens to end at the same spot.
        const score = Math.max(d, 2.5) + kind * 0.4;
        if (!best || score < best.score) {
          const len = Math.sqrt(len2);
          best = {
            score,
            d,
            tx: (bx - ax) / len,
            tz: (bz - az) / len,
            half: ROADS.widths[kind] / 2,
          };
        }
      }
    }
    return best && best.d < 12 ? best : null;
  };
  /** The top of the road's surface. */
  const surface = (x: number, z: number): number =>
    streets.at(x, z)?.y ?? heightAt(ground, x, z);

  const white = new THREE.Color(STREET.paint);
  const black = new THREE.Color(0x1c1d1f);
  const grey = new THREE.Color(STREET.pole);
  const amber = new THREE.Color(0xffb41f);

  const pole = (
    x: number,
    z: number,
    height: number,
    color: THREE.Color,
    girth = 0.11,
  ): number => {
    const y = streets.top(x, z);
    stems.add(x, z, girth / 2, y + height);
    metal.box(x, y - 0.3, z, 1, 0, girth, girth, height + 0.3, color);
    return y + height;
  };
  /** A flat sign on a post, readable from both ways along the road. */
  const plate = (
    x: number,
    y: number,
    z: number,
    r: Spot,
    cell: number,
    size: number,
  ): void => {
    for (const s of [1, -1]) {
      const ox = r.tz * (size / 2);
      const oz = -r.tx * (size / 2);
      const at = (su: number, sv: number): THREE.Vector3 =>
        new THREE.Vector3(
          x + ox * su * s + r.tx * s * 0.07,
          y + (sv * size) / 2,
          z + oz * su * s + r.tz * s * 0.07,
        );
      const u0 = cell / 4 + 0.004;
      const u1 = (cell + 1) / 4 - 0.004;
      plates.quad(
        at(-1, -1),
        at(1, -1),
        at(1, 1),
        at(-1, 1),
        {x: r.tx * s, y: 0, z: r.tz * s},
        new THREE.Color(1, 1, 1),
        [u0, 0],
        [u1, 0],
        [u1, 1],
        [u0, 1],
      );
    }
  };

  for (const thing of map.street) {
    const r = roadAt(thing.x, thing.z);
    if (!r) {
      continue;
    }
    const {x, z} = thing;
    const nx = -r.tz;
    const nz = r.tx;
    const kerb = r.half + 0.7;
    const y = surface(x, z) + 0.02;
    switch (thing.kind) {
      case "zebra":
      case "signals": {
        // Stripes the length of a stride, across the whole road.
        const long = STREET.crossingDepth / 2;
        for (
          let a = -r.half + 0.3;
          a + STREET.stripe <= r.half - 0.2;
          a += STREET.stripe * 2
        ) {
          const at = (along: number, side: number): THREE.Vector3 =>
            new THREE.Vector3(
              x + r.tx * along + nx * side,
              y,
              z + r.tz * along + nz * side,
            );
          paint.quad(
            at(-long, a),
            at(long, a),
            at(long, a + STREET.stripe),
            at(-long, a + STREET.stripe),
            UP,
            white,
          );
        }
        for (const side of [1, -1]) {
          const px = x + nx * kerb * side + r.tx * (long + 0.5) * side;
          const pz = z + nz * kerb * side + r.tz * (long + 0.5) * side;
          if (thing.kind === "zebra") {
            // Black and white bands, and the amber globe on top.
            const base = streets.top(px, pz);
            stems.add(px, pz, 0.08, base + 2.4);
            for (let band = 0; band < 6; band++) {
              metal.box(
                px,
                base + band * 0.4,
                pz,
                1,
                0,
                0.12,
                0.12,
                0.4,
                band % 2 ? white : black,
              );
            }
            metal.box(px, base + 2.4, pz, 1, 0, 0.34, 0.34, 0.34, amber);
          } else {
            const top = pole(px, pz, 3.1, grey, 0.14);
            metal.box(px, top - 1.0, pz, r.tx, r.tz, 0.3, 0.34, 1.0, black);
            const lamps = [0xd22b2b, 0xf0a81e, 0x2faa4d];
            lamps.forEach((c, n) => {
              for (const way of [1, -1]) {
                metal.box(
                  px + r.tx * 0.16 * way,
                  top - 0.32 - n * 0.3,
                  pz + r.tz * 0.16 * way,
                  r.tx,
                  r.tz,
                  0.03,
                  0.2,
                  0.2,
                  new THREE.Color(c),
                );
              }
            });
          }
        }
        break;
      }
      case "stop":
      case "yield": {
        const px = x + nx * kerb;
        const pz = z + nz * kerb;
        const top = pole(px, pz, 2.5, grey);
        plate(px, top - 0.4, pz, r, thing.kind === "stop" ? 0 : 1, 0.75);
        // And the line across the road that goes with it.
        const at = (along: number, side: number): THREE.Vector3 =>
          new THREE.Vector3(
            x + r.tx * along + nx * side,
            y,
            z + r.tz * along + nz * side,
          );
        paint.quad(
          at(-0.2, -r.half + 0.2),
          at(0.2, -r.half + 0.2),
          at(0.2, r.half - 0.2),
          at(-0.2, r.half - 0.2),
          UP,
          white,
        );
        break;
      }
      case "bus": {
        const px = x + nx * kerb;
        const pz = z + nz * kerb;
        const top = pole(px, pz, 2.8, grey);
        plate(px, top - 0.3, pz, r, 2, 0.6);
        break;
      }
      case "lamp": {
        const px = x + nx * kerb;
        const pz = z + nz * kerb;
        const top = pole(px, pz, 6.5, grey, 0.16);
        metal.box(
          px - nx * 0.7,
          top - 0.12,
          pz - nz * 0.7,
          nx,
          nz,
          1.6,
          0.12,
          0.12,
          grey,
        );
        metal.box(
          px - nx * 1.4,
          top - 0.26,
          pz - nz * 1.4,
          nx,
          nz,
          0.6,
          0.28,
          0.14,
          new THREE.Color(0xe9e6d8),
        );
        break;
      }
      case "roundabout": {
        // A painted dome in the middle of the junction.
        const sides = 16;
        const centre = new THREE.Vector3(x, y + 0.12, z);
        for (let s = 0; s < sides; s++) {
          const a0 = (s / sides) * Math.PI * 2;
          const a1 = ((s + 1) / sides) * Math.PI * 2;
          paint.tri(
            centre,
            new THREE.Vector3(
              x + Math.cos(a0) * 1.6,
              y,
              z + Math.sin(a0) * 1.6,
            ),
            new THREE.Vector3(
              x + Math.cos(a1) * 1.6,
              y,
              z + Math.sin(a1) * 1.6,
            ),
            UP,
            white,
          );
        }
        break;
      }
    }
  }

  const painted = paint.tiles(townPaint());
  const posts = metal.tiles(townMaterial());
  const signs = new THREE.Mesh(
    plates.geometry(),
    dress(
      new THREE.MeshStandardMaterial({
        map: signSheet(),
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.45,
      }),
    ),
  );
  group.add(painted, posts, signs);
  return group;
}

/** The road signs, drawn: a stop sign, a yield sign, a bus stop flag. */
function signSheet(): THREE.Texture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size * 4;
  canvas.height = size;
  const c = canvas.getContext("2d");
  if (!c) {
    throw new Error("no 2D canvas to draw the road signs on");
  }
  c.textAlign = "center";
  c.textBaseline = "middle";
  // Stop: a red octagon with a white edge.
  const octagon = (r: number): void => {
    c.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) / 8) * Math.PI * 2;
      c.lineTo(size / 2 + Math.cos(a) * r, size / 2 + Math.sin(a) * r);
    }
    c.closePath();
    c.fill();
  };
  c.fillStyle = "#ffffff";
  octagon(126);
  c.fillStyle = "#c4161c";
  octagon(114);
  c.fillStyle = "#ffffff";
  c.font = "700 76px Arial, sans-serif";
  c.fillText("STOP", size / 2, size / 2 + 4);
  // Yield: a white triangle, point down, edged in red.
  const triangle = (inset: number, colour: string): void => {
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(size + 6 + inset * 1.7, 24 + inset);
    c.lineTo(size * 2 - 6 - inset * 1.7, 24 + inset);
    c.lineTo(size * 1.5, size - 14 - inset * 2);
    c.closePath();
    c.fill();
  };
  triangle(0, "#c4161c");
  triangle(26, "#ffffff");
  c.fillStyle = "#1c1d1f";
  c.font = "700 40px Arial, sans-serif";
  c.fillText("YIELD", size * 1.5, 96);
  // Bus stop: a blue flag with a white bus-shaped block on it.
  c.fillStyle = "#1f4f9c";
  c.fillRect(size * 2 + 20, 20, size - 40, size - 40);
  c.fillStyle = "#ffffff";
  c.fillRect(size * 2 + 56, 84, size - 112, 84);
  c.fillStyle = "#1f4f9c";
  c.fillRect(size * 2 + 70, 96, size - 140, 34);
  c.fillStyle = "#ffffff";
  c.font = "700 34px Arial, sans-serif";
  c.fillText("BUS", size * 2.5, 206);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  sendPicture(texture);
  return texture;
}
