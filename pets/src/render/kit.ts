import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {painted, paintedWall} from "./painted";

/** What things in the shop are made of. "flat" takes no light at all, for
 *  lamps, and for the wall behind everything. */
export type Stuff = "paint" | "shiny" | "metal" | "flat";

const made = new Map<Stuff, THREE.Material>();
export function material(stuff: Stuff): THREE.Material {
  const was = made.get(stuff);
  if (was) {
    return was;
  }
  const mat =
    stuff === "paint"
      ? painted(new THREE.MeshLambertMaterial({vertexColors: true}))
      : stuff === "flat"
        ? paintedWall()
        : new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: stuff === "metal" ? 0.34 : 0.3,
            metalness: stuff === "metal" ? 0.4 : 0,
          });
  // So that a dog can be saved in its hat, and the hat known for what it is.
  mat.name = stuff;
  made.set(stuff, mat);
  return mat;
}

/** Collects coloured shapes and hands them back as one mesh for each stuff.
 *  Everything is placed by its middle. */
export class Kit {
  private readonly parts = new Map<Stuff, Array<THREE.BufferGeometry>>();
  private stuff: Stuff = "paint";

  of(stuff: Stuff): this {
    this.stuff = stuff;
    return this;
  }

  add(source: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
    const geo = source.index ? source.toNonIndexed() : source;
    const n = geo.attributes.position.count;
    const c = new THREE.Color(hex);
    const colour = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      c.toArray(colour, i * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colour, 3));
    geo.deleteAttribute("uv");
    const list = this.parts.get(this.stuff) ?? [];
    list.push(geo);
    this.parts.set(this.stuff, list);
    return geo;
  }

  box(
    [x, y, z]: readonly [number, number, number],
    [w, h, d]: readonly [number, number, number],
    hex: number,
    round = 0.02,
    turn = 0,
  ): THREE.BufferGeometry {
    const r = Math.min(round, w / 2.01, h / 2.01, d / 2.01);
    const geo =
      r > 0.001
        ? new RoundedBoxGeometry(w, h, d, 3, r)
        : new THREE.BoxGeometry(w, h, d);
    geo.rotateZ(turn);
    geo.translate(x, y, z);
    return this.add(geo, hex);
  }

  /** Standing up, unless tipped. */
  tube(
    [x, y, z]: readonly [number, number, number],
    r: number,
    h: number,
    hex: number,
    top = r,
    tip: readonly [number, number] = [0, 0],
  ): THREE.BufferGeometry {
    const geo = new THREE.CylinderGeometry(top, r, h, 28);
    geo.rotateX(tip[0]);
    geo.rotateZ(tip[1]);
    geo.translate(x, y, z);
    return this.add(geo, hex);
  }

  ball(
    [x, y, z]: readonly [number, number, number],
    r: number | readonly [number, number, number],
    hex: number,
  ): THREE.BufferGeometry {
    const geo = new THREE.SphereGeometry(1, 24, 16);
    const s = typeof r === "number" ? [r, r, r] : r;
    geo.scale(s[0], s[1], s[2]);
    geo.computeVertexNormals();
    geo.translate(x, y, z);
    return this.add(geo, hex);
  }

  ring(
    [x, y, z]: readonly [number, number, number],
    r: number,
    thick: number,
    hex: number,
    tip = 0,
  ): THREE.BufferGeometry {
    const geo = new THREE.TorusGeometry(r, thick, 12, 40);
    geo.rotateX(tip);
    geo.translate(x, y, z);
    return this.add(geo, hex);
  }

  build(): THREE.Group {
    const group = new THREE.Group();
    for (const [stuff, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), material(stuff));
      mesh.castShadow = mesh.receiveShadow = stuff !== "flat";
      group.add(mesh);
    }
    return group;
  }
}
