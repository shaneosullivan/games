import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {paint, type Stuff} from "../render/materials";

/** Something the cat can stand on and cannot walk through. Always square to
 *  the house, which is what keeps the collisions simple enough to trust. */
export interface Solid {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y0: number;
  y1: number;
  /** How far it moved this step; whoever is standing on it goes too. */
  dx: number;
  /** Walking into its side shoves you, as the vacuum does. */
  shoves: boolean;
  /** Claws go into it: pushed against, it can be climbed. */
  climbs?: boolean;
  /** Hot, or spiky: no place for a paw. */
  hurts?: boolean;
  /** A mattress. */
  springs?: boolean;
}

export function solid(
  x: number,
  d: number,
  w: number,
  depth: number,
  y0: number,
  y1: number,
): Solid {
  return {
    x0: x - w / 2,
    x1: x + w / 2,
    z0: -d - depth / 2,
    z1: -d + depth / 2,
    y0,
    y1,
    dx: 0,
    shoves: false,
  };
}

/**
 * Collects painted shapes and hands them back as one mesh.
 *
 * Everything is placed by its middle in x and d and by its *underside* in y,
 * because furniture stands on things.
 */
export class Kit {
  readonly parts: Array<THREE.BufferGeometry> = [];
  private stuff: Stuff = "paint";

  /** `lift` is the height of the floor all of it stands on. It is not added
   *  to a shape handed straight to `add`. */
  constructor(public lift = 0) {}

  /** What everything added from here on is made of, until told otherwise. */
  of(stuff: Stuff): this {
    this.stuff = stuff;
    return this;
  }

  add(geo: THREE.BufferGeometry, colour: number): void {
    // uv is dropped: nothing here is textured, and a part without one would
    // stop the whole merge.
    const painted = paint(geo, colour, this.stuff);
    painted.deleteAttribute("uv");
    this.parts.push(painted);
  }

  box(
    x: number,
    d: number,
    y: number,
    w: number,
    depth: number,
    h: number,
    colour: number,
    round = 0.08,
  ): void {
    const r = Math.min(round, w / 2.01, h / 2.01, depth / 2.01);
    const geo =
      r > 0
        ? new RoundedBoxGeometry(w, h, depth, 2, r)
        : new THREE.BoxGeometry(w, h, depth);
    geo.translate(x, this.lift + y + h / 2, -d);
    this.add(geo, colour);
  }

  cylinder(
    x: number,
    d: number,
    y: number,
    r: number,
    h: number,
    colour: number,
    top = r,
  ): void {
    const geo = new THREE.CylinderGeometry(top, r, h, r > 0.25 ? 40 : 18);
    geo.translate(x, this.lift + y + h / 2, -d);
    this.add(geo, colour);
  }

  /** The one shape placed by its middle: balls float, sit in and stick out. */
  ball(
    x: number,
    d: number,
    y: number,
    rx: number,
    ry: number,
    rz: number,
    colour: number,
  ): void {
    const big = Math.max(rx, ry, rz) > 0.3;
    const geo = new THREE.SphereGeometry(1, big ? 30 : 14, big ? 20 : 10);
    geo.scale(rx, ry, rz);
    geo.translate(x, this.lift + y, -d);
    this.add(geo, colour);
  }

  mesh(material: THREE.Material, casts = true): THREE.Mesh {
    const mesh = new THREE.Mesh(mergeGeometries(this.parts, false), material);
    mesh.castShadow = casts;
    mesh.receiveShadow = true;
    return mesh;
  }
}
