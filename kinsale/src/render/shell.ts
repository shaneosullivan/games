import * as THREE from "three";
import {CANNON} from "../config";
import {SPLASH_GLSL, splash} from "./air";
import {dress} from "./lit";
import {plain} from "./plain";

// Smooth, shiny, made things: the boats. A shape is a row of rings,
// each joined to the next, with the light rolling round it; and a material
// that knows paint from glass from rubber.

type P = readonly [number, number, number];

/** What a face is made of. */
export interface Stuff {
  color: THREE.ColorRepresentation;
  /** 1 takes the colour of the thing itself: each hull its own. */
  paint?: number;
  rough?: number;
  metal?: number;
}

export class Shell {
  private readonly position: Array<number> = [];
  private readonly normal: Array<number> = [];
  private readonly color: Array<number> = [];
  private readonly stuff: Array<number> = [];

  private put(p: THREE.Vector3, n: THREE.Vector3, s: Stuff): void {
    const c = new THREE.Color(s.color);
    this.position.push(p.x, p.y, p.z);
    this.normal.push(n.x, n.y, n.z);
    this.color.push(c.r, c.g, c.b);
    this.stuff.push(s.paint ?? 0, s.rough ?? 0.5, s.metal ?? 0);
  }

  /** Rings of points, all with as many as each other. `outOf` is somewhere
   *  inside, which is how it knows which way is out. */
  loft(
    rings: ReadonlyArray<ReadonlyArray<P>>,
    stuff: Stuff | ((ring: number, point: number) => Stuff),
    outOf: P,
  ): void {
    const n = rings[0].length;
    const v = rings.map(r => r.map(p => new THREE.Vector3(...p)));
    const normals = v.map(r => r.map(() => new THREE.Vector3()));
    const centre = new THREE.Vector3(...outOf);
    const face = new THREE.Vector3();
    const e = new THREE.Vector3();
    for (let i = 0; i + 1 < v.length; i++) {
      for (let k = 0; k + 1 < n; k++) {
        face
          .copy(v[i + 1][k + 1])
          .sub(v[i][k])
          .cross(e.copy(v[i + 1][k]).sub(v[i][k + 1]));
        e.copy(v[i][k])
          .add(v[i + 1][k + 1])
          .multiplyScalar(0.5)
          .sub(centre);
        if (face.dot(e) < 0) {
          face.negate();
        }
        for (const [a, b] of [
          [i, k],
          [i + 1, k],
          [i, k + 1],
          [i + 1, k + 1],
        ]) {
          normals[a][b].add(face);
        }
      }
    }
    normals.forEach(r => r.forEach(m => m.normalize()));
    for (let i = 0; i + 1 < v.length; i++) {
      for (let k = 0; k + 1 < n; k++) {
        const s = typeof stuff === "function" ? stuff(i, k) : stuff;
        for (const [a, b] of [
          [i, k],
          [i + 1, k],
          [i + 1, k + 1],
          [i, k],
          [i + 1, k + 1],
          [i, k + 1],
        ]) {
          this.put(v[a][b], normals[a][b], s);
        }
      }
    }
  }

  quad(a: P, b: P, c: P, d: P, n: P, s: Stuff): void {
    const v = [a, b, c, d].map(p => new THREE.Vector3(...p));
    const m = new THREE.Vector3(...n).normalize();
    for (const k of [0, 1, 2, 0, 2, 3]) {
      this.put(v[k], m, s);
    }
  }

  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    s: Stuff,
  ): void {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z);
    this.take(g, s);
  }

  /** A round bar from one place to another. */
  bar(a: P, b: P, r0: number, r1: number, sides: number, s: Stuff): void {
    const p = new THREE.Vector3(...a);
    const q = new THREE.Vector3(...b);
    const long = p.distanceTo(q);
    const g = new THREE.CylinderGeometry(r1, r0, long, sides, 1, false)
      .toNonIndexed()
      .translate(0, long / 2, 0)
      .applyQuaternion(
        new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          q.sub(p).normalize(),
        ),
      )
      .translate(...a);
    this.take(g, s);
  }

  private take(g: THREE.BufferGeometry, s: Stuff): void {
    const p = g.getAttribute("position");
    const n = g.getAttribute("normal");
    for (let i = 0; i < p.count; i++) {
      this.put(
        new THREE.Vector3().fromBufferAttribute(p, i),
        new THREE.Vector3().fromBufferAttribute(n, i),
        s,
      );
    }
    g.dispose();
  }

  /** Every face wound the way that its light says it looks. Both sides of them
   *  are drawn, and one seen from behind is lit from behind. */
  private wind(): void {
    const {position: p, normal: n, color, stuff} = this;
    const [a, b, c, m] = [0, 1, 2, 3].map(() => new THREE.Vector3());
    for (let k = 0; k < p.length; k += 9) {
      a.fromArray(p, k);
      b.fromArray(p, k + 3).sub(a);
      c.fromArray(p, k + 6).sub(a);
      m.set(0, 0, 0);
      for (const v of [0, 3, 6]) {
        m.add(a.fromArray(n, k + v));
      }
      if (b.cross(c).dot(m) >= 0) {
        continue;
      }
      for (const all of [p, n, color, stuff]) {
        for (let q = k + 3; q < k + 6; q++) {
          [all[q], all[q + 3]] = [all[q + 3], all[q]];
        }
      }
    }
  }

  geometry(): THREE.BufferGeometry {
    this.wind();
    const g = new THREE.BufferGeometry();
    const set = (name: string, data: Array<number>): void => {
      g.setAttribute(
        name,
        new THREE.BufferAttribute(new Float32Array(data), 3),
      );
    };
    set("position", this.position);
    set("normal", this.normal);
    set("shade", this.color);
    set("stuff", this.stuff);
    return g;
  }
}

/** `afloat` rides the water: up and down, and rolling a little. */
export function shellMaterial(afloat: boolean): THREE.MeshStandardMaterial {
  return dress(new THREE.MeshStandardMaterial({side: THREE.DoubleSide}), {
    uniforms: {splash},
    vertexPars: /* glsl */ `
        ${afloat ? SPLASH_GLSL : ""}
        attribute vec3 shade;
        attribute vec3 stuff;
        varying vec3 vShade;
        varying vec3 vStuff;`,
    vertex: /* glsl */ `
        vShade = shade;
        vStuff = stuff;
        ${
          afloat
            ? `{
          vec3 root = instanceMatrix[3].xyz;
          float roll = sin(airTime * 1.1 + root.x * 0.7) * 0.022 + sin(airTime * 0.73 + root.z) * 0.014;
          float pitch = sin(airTime * 0.9 + root.z * 0.6) * 0.012;
          vec2 rock = rocked(root.xz);
          roll += rock.y * ${CANNON.rock.roll.toFixed(2)} * sin(rock.x * 2.9);
          pitch += rock.y * ${CANNON.rock.pitch.toFixed(2)} * sin(rock.x * 2.3 + 1.0);
          transformed.y += rock.y * ${CANNON.rock.lift.toFixed(2)} * sin(rock.x * 2.6);
          transformed.z += -transformed.y * roll;
          transformed.y += position.z * roll + position.x * pitch + sin(airTime * 0.8 + root.x * 0.2 + root.z * 0.3) * 0.05;
        }`
            : ""
        }`,
    fragmentPars: "varying vec3 vShade; varying vec3 vStuff;",
    colour: /* glsl */ `
        // Not USE_INSTANCING_COLOR: the fragment stage is never told that.
        #ifdef USE_COLOR
          diffuseColor.rgb = mix(vShade, vColor.rgb * vShade, step(0.5, vStuff.x));
        #else
          diffuseColor.rgb = vShade;
        #endif`,
    rough: "roughnessFactor = vStuff.y;",
    bend: "metalnessFactor = vStuff.z;",
  });
}

/** The same for boats that are a long way off: no shine, and no rocking. */
export function plainShell(shade: boolean): THREE.ShaderMaterial {
  return plain({
    shade,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 shade;
      attribute vec3 stuff;
      varying vec3 vShade;
      void main() {
        vShade = shade;
        mat4 to = modelMatrix;
        #ifdef USE_INSTANCING
          to = to * instanceMatrix;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vShade *= mix(vec3(1.0), instanceColor, step(0.5, stuff.x));
        #endif
        vec3 at = (to * vec4(position, 1.0)).xyz;
        vec3 n = normalize(mat3(to) * normal);
        shine(at, dot(n, cameraPosition - at) < 0.0 ? -n : n);
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vShade;
      void main() {
        gl_FragColor = vec4(lit(vShade), 1.0);
      }`,
  });
}
