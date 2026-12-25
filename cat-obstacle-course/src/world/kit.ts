import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {paint, type Stuff} from "../render/materials";
import {roundBox} from "./roundBox";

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
  /** The far side of it can be climbed as well, going down. */
  rock?: boolean;
  /** Goes round under whoever is on it, back the way they came, at this many
   *  units a second. */
  belt?: number;
  /** Hot, or spiky: no place for a paw. */
  hurts?: boolean;
  /** Leaves no shade on the floor round it: it is not meant to be noticed. */
  faint?: boolean;
  /** Sore to stand on, but not enough to be thrown off: it is danced on. */
  prickly?: boolean;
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

/** How many sides something this big needs to look round. */
const roundness = (r: number): number =>
  Math.max(
    7,
    Math.min(32, Math.round(9 + 22 * Math.sqrt(r) - 3 / (r * 40 + 1))),
  );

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

  add(geo: THREE.BufferGeometry, colour: number, sides = false): void {
    // uv is dropped: nothing here is textured, and a part without one would
    // stop the whole merge.
    const painted = paint(geo, colour, this.stuff, sides);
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
      // Rounder than this and nobody could tell.
      r > 0.025 ? roundBox(w, h, depth, r) : new THREE.BoxGeometry(w, h, depth);
    geo.translate(x, this.lift + y + h / 2, -d);
    this.add(geo, colour, true);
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
    const geo = new THREE.CylinderGeometry(
      top,
      r,
      h,
      roundness(Math.max(r, top)),
    );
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
    /** Fewer, for things there are a great many of. */
    round = roundness(Math.max(rx, ry, rz)),
  ): void {
    const geo = new THREE.SphereGeometry(1, round, Math.ceil(round * 0.65));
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
