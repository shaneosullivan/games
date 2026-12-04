import * as THREE from "three";
import {UNREFLECTED, WAKE} from "../config";

/**
 * The wake behind the frog as it swims: a V of little crests trailing back
 * from its head, the way water folds away behind anything moving through
 * it, and white water churned up at the front.
 *
 * Every crest starts at the frog and drifts straight out sideways at a
 * fixed share of the frog's speed while the frog goes on ahead, so the
 * crests line up by themselves into two arms at the angle that share makes
 * — about twenty degrees either side, which is the angle of every wake on
 * calm water, a duck's and a ship's alike. Each is a soft bright streak
 * laid along its arm, growing longer and fading as it goes, and they are
 * drawn adding light to the water, so where they cross they brighten the
 * way crests do.
 */
export class Wake {
  private readonly crests: THREE.InstancedMesh;
  private readonly foam: THREE.InstancedMesh;
  private readonly live: Array<Crest> = [];
  private readonly froth: Array<Crest> = [];
  private sinceCrest = 0;
  private sinceAcross = 0;
  private sinceFoam = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly c = new THREE.Color();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene) {
    // Laid flat on the water and long across x, so a crest's length is its
    // x scale and its turn about y lays it along its arm.
    const streak = new THREE.PlaneGeometry(1, 1);
    streak.rotateX(-Math.PI / 2);
    this.crests = new THREE.InstancedMesh(
      streak,
      glow(streakTexture()),
      WAKE.most,
    );
    this.foam = new THREE.InstancedMesh(
      streak.clone(),
      glow(puffTexture()),
      WAKE.most,
    );
    for (const mesh of [this.crests, this.foam]) {
      mesh.layers.set(UNREFLECTED);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.instanceColor = new THREE.InstancedBufferAttribute(
        new Float32Array(WAKE.most * 3),
        3,
      );
      scene.add(mesh);
    }
  }

  /**
   * The frog swimming: at `x`, `z`, heading along `dir` (flat, unit) at
   * `speed`. Called every frame it swims; the crests and the foam come off
   * it at their own steady rates whatever the frame rate.
   */
  swim(x: number, z: number, dir: THREE.Vector3, speed: number, dt: number) {
    this.sinceCrest += dt;
    while (this.sinceCrest >= WAKE.every) {
      this.sinceCrest -= WAKE.every;
      const base = Math.atan2(-dir.x, -dir.z) + Math.PI / 2;
      for (const side of [-1, 1]) {
        // Out at right angles to the way it is going, at the share of its
        // speed that keeps them on the arms of the V at `WAKE.angle`. Each
        // crest lies steeper than the arm it is on — `WAKE.slant` — so the
        // arm is a row of short slanted crests, staggered like the barbs of
        // a feather, rather than a line drawn on the water.
        const out = Math.tan(WAKE.angle) * speed;
        this.add(this.live, {
          x: x - dir.x * WAKE.behind - dir.z * side * 0.12,
          z: z - dir.z * WAKE.behind + dir.x * side * 0.12,
          vx: -dir.z * side * out,
          vz: dir.x * side * out,
          // A little different every time: a wake drawn with a ruler is
          // a pattern, and water is not.
          yaw: base + side * (WAKE.slant + (Math.random() - 0.5) * 0.25),
          age: 0,
          life: WAKE.life * (0.85 + Math.random() * 0.3),
          long: WAKE.long * (0.7 + Math.random() * 0.6),
          grows: WAKE.grows,
          bright: WAKE.bright,
        });
      }
    }
    // And the crests across the middle of the V, square to the way it is
    // going, left where they are made: as the frog goes on they are further
    // behind it and so wider, filling the V from arm to arm, fainter.
    this.sinceAcross += dt;
    while (this.sinceAcross >= WAKE.acrossEvery) {
      this.sinceAcross -= WAKE.acrossEvery;
      this.add(this.live, {
        x: x - dir.x * WAKE.behind,
        z: z - dir.z * WAKE.behind,
        vx: 0,
        vz: 0,
        yaw: Math.atan2(-dir.x, -dir.z),
        age: 0,
        life: WAKE.life,
        long: 0.1,
        grows: 2 * Math.tan(WAKE.angle) * speed * 0.8,
        bright: WAKE.acrossBright,
      });
    }
    this.sinceFoam += dt;
    while (this.sinceFoam >= WAKE.foamEvery) {
      this.sinceFoam -= WAKE.foamEvery;
      // Churned up round its head and shoulders and left behind.
      const side = Math.random() * 2 - 1;
      this.add(this.froth, {
        x: x + dir.x * 0.1 - dir.z * side * 0.25,
        z: z + dir.z * 0.1 + dir.x * side * 0.25,
        vx: -dir.z * side * 0.3,
        vz: dir.x * side * 0.3,
        yaw: Math.random() * Math.PI * 2,
        age: 0,
        life: WAKE.foamLife,
        long: WAKE.foamSize,
        grows: 0,
        bright: WAKE.foamBright,
      });
    }
  }

  private add(list: Array<Crest>, crest: Crest): void {
    if (list.length >= WAKE.most) {
      list.shift();
    }
    list.push(crest);
  }

  update(dt: number): void {
    this.draw(this.live, this.crests, dt, (one, t, s) => {
      // Longer as it spreads, and flattening and fading as it goes: a crest
      // rises quickly behind the frog and dies away slowly.
      s.set(one.long + one.grows * one.age, 1, WAKE.wide * (1 + 0.6 * t));
      return one.bright * (1 - t) ** 1.5 * Math.min(1, t * 10);
    });
    this.draw(this.froth, this.foam, dt, (one, t, s) => {
      const size = one.long * (0.6 + t);
      s.set(size, 1, size);
      return one.bright * (1 - t) * (1 - t);
    });
  }

  private draw(
    list: Array<Crest>,
    mesh: THREE.InstancedMesh,
    dt: number,
    shape: (one: Crest, t: number, s: THREE.Vector3) => number,
  ): void {
    for (let i = list.length - 1; i >= 0; i--) {
      const one = list[i];
      one.age += dt;
      one.x += one.vx * dt;
      one.z += one.vz * dt;
      if (one.age >= one.life) {
        list.splice(i, 1);
      }
    }
    list.forEach((one, i) => {
      const t = one.age / one.life;
      const light = shape(one, t, this.s);
      this.q.setFromAxisAngle(this.up, one.yaw);
      this.p.set(one.x, WAKE.above, one.z);
      this.m.compose(this.p, this.q, this.s);
      mesh.setMatrixAt(i, this.m);
      // Drawn adding light, so dimming the colour is fading it out.
      mesh.setColorAt(i, this.c.setScalar(light));
    });
    mesh.count = list.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  }
}

interface Crest {
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  age: number;
  life: number;
  /** How long it starts, how much longer a second, how bright at most. */
  long: number;
  grows: number;
  bright: number;
}

function glow(map: THREE.Texture): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map,
    color: 0xffffff,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: true,
  });
}

/**
 * A crest: a soft bright ridge, its light on the near side of it falling
 * off into a faint trough behind, fading at its ends, and broken along its
 * length — a crest on real water catches the light in patches, not as one
 * clean stroke.
 */
function streakTexture(): THREE.Texture {
  return painted(128, 32, (u, v) => {
    // Off-centre across: a sharp lit face and a long soft back.
    const d = v - 0.42;
    const across =
      d < 0 ? Math.exp(-((d / 0.1) ** 2)) : Math.exp(-((d / 0.22) ** 2));
    const ends = Math.sin(Math.PI * u) ** 1.2;
    const broken =
      0.78 + 0.14 * Math.sin(u * 13 + 1.3) + 0.08 * Math.sin(u * 31 + v * 5);
    return across * ends * Math.max(0, broken);
  });
}

/** A puff of foam: soft, round, a little broken up. */
function puffTexture(): THREE.Texture {
  return painted(64, 64, (u, v) => {
    const d = Math.hypot(u - 0.5, v - 0.5) * 2;
    const grain = 0.75 + 0.25 * Math.sin(u * 37) * Math.sin(v * 41);
    return Math.max(0, 1 - d) ** 1.5 * grain;
  });
}

function painted(
  w: number,
  h: number,
  light: (u: number, v: number) => number,
): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d");
  if (g) {
    const image = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const k = Math.round(
          255 * Math.max(0, Math.min(1, light(x / (w - 1), y / (h - 1)))),
        );
        const at = (y * w + x) * 4;
        image.data[at] = k;
        image.data[at + 1] = k;
        image.data[at + 2] = k;
        image.data[at + 3] = 255;
      }
    }
    g.putImageData(image, 0, 0);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
