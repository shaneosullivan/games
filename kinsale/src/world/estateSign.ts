import * as THREE from "three";
import {ELTINS_WOOD} from "../config";
import {MeshBuilder, Paint} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {Frame} from "./frame";
import {placard} from "./signs";
import {solids} from "./solids";
import type {Streets} from "./streets";

// The name of Eltin's Wood at the way in to it: a low stone wall on the verge,
// with the name on a slab on the front.

export function buildEstateSign(streets: Streets): THREE.Group {
  const {name, at, faces, wide, deep, tall, slab, ink} = ELTINS_WOOD;
  const [x, z] = at;
  const out = {x: -Math.sin(faces), z: -Math.cos(faces)};
  const foot = streets.top(x, z);
  const b = new MeshBuilder();
  b.bare(0.3);
  const f = new Frame(b, at, [-out.x, -out.z], foot);
  const stone = new Paint(0x8a8275, LAYER.stone);
  const cap = new Paint(0xb9b2a3, LAYER.concrete);
  f.box(0, 0, -0.5, wide, deep, tall + 0.5, stone);
  f.box(0, 0, tall, wide + 0.12, deep + 0.12, 0.09, cap);
  const [across, high] = [wide - 0.3, tall - 0.3];
  const front = deep / 2 + 0.03;
  f.box(0, -deep / 2, 0.15, across + 0.08, 0.05, high + 0.08, cap);
  const board = placard(
    new THREE.Vector3(
      x + out.x * front,
      foot + 0.19 + high / 2,
      z + out.z * front,
    ),
    out,
    across,
    high,
    [1024, Math.round((1024 * high) / across)],
    (c, w, h) => {
      c.fillStyle = slab;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = c.fillStyle = ink;
      c.lineWidth = 7;
      c.strokeRect(22, 22, w - 44, h - 44);
      c.font = `700 ${h * 0.4}px Georgia, "Times New Roman", serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(name, w / 2, h / 2 + 6, w - 110);
    },
  );
  const corner = (u: number, d: number): {x: number; z: number} => ({
    x: x + out.z * u + out.x * d,
    z: z - out.x * u + out.z * d,
  });
  const [u, d] = [wide / 2, deep / 2];
  solids.add(
    [corner(-u, -d), corner(u, -d), corner(u, d), corner(-u, d)],
    foot + tall + 0.09,
  );
  const group = new THREE.Group();
  group.add(b.tiles(townMaterial()), board);
  return group;
}
