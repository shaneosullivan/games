import * as THREE from "three";
import {Pan} from "../bakery/pan";
import {
  BIKES,
  DOGS,
  EXPERIENCES,
  HORSES,
  KART,
  PREVIEW,
  RALLY,
  SAILING,
} from "../config";
import {Wheel} from "../fair/wheel";
import {balloonModel} from "../balloon/balloon";
import {wearAlike} from "../render/upClose";
import type {UpClose} from "../render/upClose";
import {YORKIE, hairs} from "../horses/dogShape";
import {Dog, type Yard} from "../horses/dogs";
import {shadowPicture} from "../horses/herd";
import {Horse} from "../horses/horse";
import {partsOf} from "../kart/kart";
import type {Coat} from "../horses/coat";
import {speedboat} from "../world/boats";
import {Experience, HUD} from "./hud";
import {Pint} from "../pub/pint";
import {Levels, Stout} from "../pub/stout";

// The moving pictures on the buttons for the go-kart, the horses, the rally car
// and the bicycle: the real ones, going along with the dust flying up behind.
//
// Each is a small scene of its own, drawn to one side and then laid on the
// screen right where its button is, so the button itself has nothing on it but
// its edge and its name. A second canvas for each would want all of the models
// on the graphics card again. Nothing is drawn while they are put away.

const {lerp, smoothstep} = THREE.MathUtils;

function painted(
  wide: number,
  tall: number,
  paint: (g: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = wide;
  canvas.height = tall;
  paint(canvas.getContext("2d")!);
  const made = new THREE.CanvasTexture(canvas);
  made.colorSpace = THREE.SRGBColorSpace;
  return made;
}

/** The sky, down to a line of hills, and how far down the picture that is. */
const backdrop = (low: number): THREE.Texture =>
  painted(256, 160, g => {
    const sky = g.createLinearGradient(0, 0, 0, low * 160);
    sky.addColorStop(0, "#6fa9dc");
    sky.addColorStop(1, PREVIEW.haze);
    g.fillStyle = sky;
    g.fillRect(0, 0, 256, 160);
    for (const [y, high, colour] of [
      [low * 160 - 13, 6, "#a3bf95"],
      [low * 160 - 5, 4, "#86a96a"],
    ] as const) {
      g.fillStyle = colour;
      g.beginPath();
      g.moveTo(0, 160);
      for (let x = 0; x <= 256; x += 4) {
        g.lineTo(x, y + Math.sin(x * 0.033 + y) * high);
      }
      g.lineTo(256, 160);
      g.fill();
    }
  });

const GROUND = {
  road: "#a2a3a4",
  field: "#79a24c",
  gravel: "#b79f7a",
  water: "#3f7f9c",
};
type Ground = keyof typeof GROUND;

/** What is under them, `PREVIEW.tile` metres each way. */
const floor = (kind: Ground): THREE.Texture => {
  const made = painted(256, 256, g => {
    g.fillStyle = GROUND[kind];
    g.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 900; k++) {
      const pale = Math.random() < 0.5;
      g.fillStyle = pale ? "rgba(255,255,220,0.13)" : "rgba(10,30,0,0.13)";
      const long = kind === "road" ? 3 : 4 + Math.random() * 12;
      g.fillRect(Math.random() * 256, Math.random() * 256, long, 3);
    }
    if (kind === "road") {
      g.fillStyle = "#eceae0";
      g.fillRect(20, 22, 110, 8);
    }
  });
  made.wrapS = made.wrapT = THREE.RepeatWrapping;
  made.repeat.set(PREVIEW.floor / PREVIEW.tile, PREVIEW.floor / PREVIEW.tile);
  made.anisotropy = 4;
  return made;
};

interface Puff {
  sprite: THREE.Sprite;
  age: number;
  lasts: number;
  up: number;
  size: number;
}

/** One of them: whatever it is goes to the right, and stays where it is while
 *  the ground goes by. */
class Scene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(PREVIEW.fov, 1, 0.1, 80);
  readonly target = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    samples: 4,
  });
  private readonly ground: THREE.Texture;
  private readonly puffs: Array<Puff> = [];
  private next = 0;
  private due = 0;
  private time = 0;
  /** What is only there while somebody is looking: see render/upClose.ts. */
  paints: ReadonlyArray<UpClose> = [];

  constructor(
    kind: Ground,
    private readonly speed: number,
    private readonly dust: {
      from: readonly [number, number];
      each: number;
      size: number;
      colour: number;
    },
    look: {
      from: readonly [number, number, number];
      at: readonly [number, number, number];
    },
    shade: readonly [number, number],
    thing: THREE.Object3D,
    private readonly move: (dt: number, time: number) => void,
  ) {
    const {scene, camera} = this;
    scene.fog = new THREE.Fog(PREVIEW.haze, 9, 26);
    this.ground = floor(kind);
    const flat = new THREE.Mesh(
      new THREE.PlaneGeometry(PREVIEW.floor, PREVIEW.floor).rotateX(
        -Math.PI / 2,
      ),
      new THREE.MeshBasicMaterial({map: this.ground}),
    );
    const under = new THREE.Mesh(
      new THREE.PlaneGeometry(...shade).rotateX(-Math.PI / 2),
      shadowPicture(),
    );
    under.position.y = 0.01;
    const sun = new THREE.DirectionalLight(0xfff2dc, PREVIEW.sun);
    sun.position.set(2, 5, 4);
    scene.add(
      flat,
      under,
      thing,
      sun,
      new THREE.HemisphereLight(0xdcecff, 0x8a8a70, PREVIEW.sky),
    );
    camera.position.set(...look.from);
    camera.lookAt(...look.at);
    const [x, y, z] = look.from.map((v, k) => v - look.at[k]);
    const half = Math.tan(THREE.MathUtils.degToRad(PREVIEW.fov / 2));
    scene.background = backdrop(0.5 - y / Math.hypot(x, z) / half / 2);

    const soft = painted(64, 64, g => {
      const fade = g.createRadialGradient(32, 32, 2, 32, 32, 31);
      fade.addColorStop(0, "rgba(255,255,255,0.9)");
      fade.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = fade;
      g.fillRect(0, 0, 64, 64);
    });
    const many = Math.ceil(dust.each * PREVIEW.lasts[1]) + 1;
    for (let k = 0; k < many; k++) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: soft,
          color: dust.colour,
          depthWrite: false,
          opacity: 0,
        }),
      );
      this.puffs.push({sprite, age: 1, lasts: 1, up: 0, size: 0});
      scene.add(sprite);
    }
    // Under way already the first time it is seen.
    for (let k = 0; k < 60; k++) {
      this.step(1 / 30);
    }
  }

  step(dt: number): void {
    const {ground, puffs, dust, speed} = this;
    this.time += dt;
    this.move(dt, this.time);
    ground.offset.x = (ground.offset.x + (speed * dt) / PREVIEW.tile) % 1;
    for (this.due += dust.each * dt; this.due >= 1; this.due--) {
      const puff = puffs[this.next];
      this.next = (this.next + 1) % puffs.length;
      const [back, wide] = dust.from;
      puff.age = 0;
      puff.lasts = lerp(...PREVIEW.lasts, Math.random());
      puff.up = 0.25 + Math.random() * 0.5;
      puff.size = dust.size * (0.7 + Math.random() * 0.6);
      puff.sprite.position.set(
        -back - Math.random() * 0.2,
        0.06,
        (Math.random() < 0.5 ? -1 : 1) * wide,
      );
      puff.sprite.material.rotation = Math.random() * 6;
    }
    for (const puff of puffs) {
      const {sprite} = puff;
      puff.age += dt;
      const t = Math.min(1, puff.age / puff.lasts);
      sprite.visible = t < 1;
      sprite.position.x -= speed * PREVIEW.trails * dt;
      sprite.position.y += puff.up * dt;
      sprite.scale.setScalar(puff.size * (0.35 + 1.65 * Math.sqrt(t)));
      sprite.material.opacity = 0.75 * smoothstep(t, 0, 0.08) * (1 - t);
    }
  }
}

/** A copy of something to be driven. Nothing that is done to it here is seen
 *  out there. */
function copyOf(
  what: THREE.Object3D,
  /** Gets what it is painted with, if that is only there when it is asked for. */
  paints: Array<UpClose> = [],
): THREE.Object3D {
  const model = what.clone(true);
  // Not from where it is parked.
  model.position.set(0, 0, 0);
  model.rotation.set(0, 0, 0);
  const known = new Map<THREE.Material, THREE.Material>();
  model.traverse(o => {
    o.visible = true;
    if (o instanceof THREE.Mesh) {
      const was = o.material as THREE.MeshStandardMaterial;
      let made = known.get(was) as THREE.MeshStandardMaterial | undefined;
      if (!made) {
        // A copy leaves behind the light and weather of the town, which are
        // for where things really are.
        made = was.clone();
        made.defines = {STANDARD: ""};
        made.metalness *= 0.5;
        known.set(was, made);
        const paint = wearAlike(was, made);
        if (paint) {
          paints.push(paint);
        }
      }
      o.material = made;
    }
  });
  return model;
}

/** The kart from the car park or one of the cars, driving. */
function drivingScene(
  what: THREE.Object3D,
  look: typeof PREVIEW.kart | typeof PREVIEW.rally,
  kind: Ground,
  wheels: {front: number; back: number},
  shade: readonly [number, number],
): Scene {
  const paints: Array<UpClose> = [];
  const model = copyOf(what, paints);
  const holder = new THREE.Group();
  holder.add(model);
  const {speed} = look;
  const part = (name: string): THREE.Object3D | undefined =>
    model.getObjectByName(name);
  const steers = [part("steer_L"), part("steer_R")];
  const front = [part("wheel_FL"), part("wheel_FR")];
  const axle = part("axle");
  const made = new Scene(
    kind,
    speed,
    look.dust,
    look,
    shade,
    holder,
    (dt, time) => {
      // A little from side to side, as nobody drives dead straight.
      const sway = Math.sin(time * 1.7);
      holder.rotation.y = -Math.PI / 2 + 0.09 * sway;
      holder.rotation.x = 0.012 * Math.sin(time * 9);
      holder.position.set(0, 0.008 * Math.abs(Math.sin(time * 23)), 0);
      holder.position.z = 0.12 * Math.sin(time * 1.7 - 1);
      for (const s of steers) {
        s?.rotation.set(0, 0.16 * Math.cos(time * 1.7), 0);
      }
      for (const w of front) {
        w?.rotateX((-speed * dt) / wheels.front);
      }
      axle?.rotateX((-speed * dt) / wheels.back);
    },
  );
  made.paints = paints;
  return made;
}

/** One of the bicycles, going along with its pedals turning. */
function cyclingScene(what: THREE.Object3D): Scene {
  const look = PREVIEW.cycle;
  const {speed} = look;
  const {wheels, bike} = BIKES.spec;
  const model = copyOf(what);
  const {steering, upright, crank, pedals, wheelLeft, axle} = partsOf(model);
  const holder = new THREE.Group();
  holder.add(model);
  const up = new THREE.Vector3(0, 1, 0);
  const turned = new THREE.Quaternion();
  const shade = [1.9, 0.7] as const;
  return new Scene(
    "road",
    speed,
    look.dust,
    look,
    shade,
    holder,
    (dt, time) => {
      const bend = Math.cos(time * 1.7);
      holder.rotation.y = -Math.PI / 2 + 0.07 * Math.sin(time * 1.7);
      holder.position.z = 0.08 * Math.sin(time * 1.7 - 1);
      // It leans the way it turns.
      model.rotation.z = 0.07 * bend;
      turned.setFromAxisAngle(up, 0.1 * bend);
      steering.quaternion.copy(upright).multiply(turned);
      wheelLeft.rotateX((-speed * dt) / wheels.front);
      axle.rotateX((-speed * dt) / wheels.back);
      const round = ((speed / wheels.back) * dt) / bike.gear;
      crank?.rotateX(-round);
      pedals.forEach(p => p.rotateX(round));
    },
  );
}

function horseScene(): Scene {
  const {speed, which} = PREVIEW.horse;
  const horse = new Horse(HORSES.herd[which].coat as Coat, 1, "horse", false);
  horse.mesh.rotation.y = Math.PI / 2;
  const going = {
    speed,
    climb: 0,
    air: 0,
    swim: 0,
    graze: 0,
    look: 0,
    lean: 0,
    slope: 0,
  };
  return new Scene(
    "field",
    speed,
    PREVIEW.horse.dust,
    PREVIEW.horse,
    [3, 1.3],
    horse.mesh,
    dt => horse.pose(going, dt),
  );
}

/** One of the balloons, just off the ground. */
function balloonScene(): Scene {
  const look = PREVIEW.balloon;
  // With its burner lit, as everything on a copy is there to be seen.
  const paints: Array<UpClose> = [];
  const model = copyOf(balloonModel(look.which).group, paints);
  const holder = new THREE.Group();
  holder.add(model);
  holder.scale.setScalar(look.share);
  const made = new Scene(
    "field",
    look.speed,
    look.dust,
    look,
    [1.9, 1.9],
    holder,
    (_, time) => {
      holder.position.y = look.up + 0.09 * Math.sin(time * 1.1);
      holder.rotation.z = 0.03 * Math.sin(time * 0.8);
    },
  );
  made.paints = paints;
  return made;
}

/** The big wheel at the fair, going round. */
function fairScene(): Scene {
  const look = PREVIEW.fair;
  const wheel = new Wheel();
  // As with the boat, what they are painted in is for the town.
  const plain = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.5,
  });
  wheel.group.traverse(part => {
    if (part instanceof THREE.Mesh) {
      part.material = plain;
    }
  });
  const holder = new THREE.Group();
  holder.add(wheel.group);
  holder.scale.setScalar(look.share);
  holder.rotation.y = look.turned;
  return new Scene("field", 0, look.dust, look, [2.4, 1.6], holder, dt => {
    wheel.step(null, dt * look.hurries);
  });
}

/** A speedboat with its bow up, and the water flying behind it. */
function boatScene(): Scene {
  const look = PREVIEW.boat;
  const shape = speedboat().geometry.clone();
  // What it is made of is for the town's own paint, which is not for in here.
  shape.setAttribute("color", shape.getAttribute("shade"));
  const hull = new THREE.Mesh(
    shape,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.4,
      side: THREE.DoubleSide,
    }),
  );
  const {lifts} = SAILING.kinds[3];
  return new Scene(
    "water",
    look.speed,
    look.dust,
    look,
    [7, 2.6],
    hull,
    (_, time) => {
      hull.position.y = 0.1 + 0.06 * Math.sin(time * 5.3);
      hull.rotation.z = lifts + 0.02 * Math.sin(time * 4.1);
      hull.rotation.x = 0.03 * Math.sin(time * 1.7);
    },
  );
}

/** What there is behind one of the buttons, whatever it is of. */
type Card = Pick<Scene, "scene" | "camera" | "target" | "step"> &
  Partial<Pick<Scene, "paints">>;

/** A pancake being tossed, and always caught. */
function cookScene(): Card {
  const {from, at, high, air, rests} = PREVIEW.cook;
  const scene = new THREE.Scene();
  scene.background = painted(128, 128, g => {
    g.fillStyle = "#cfe0b4";
    g.fillRect(0, 0, 128, 128);
    for (let j = 0; j < 8; j++) {
      for (let i = -1; i < 5; i++) {
        g.fillStyle = (i + j) % 3 ? "#f7f2df" : "#eef3d9";
        g.fillRect(i * 32 + (j % 2) * 16 + 1, j * 16 + 1, 30, 14);
      }
    }
  });
  const key = new THREE.DirectionalLight(0xfff0d8, PREVIEW.sun);
  key.position.set(-1.5, 3, 2);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb79c74, PREVIEW.sky), key);
  const camera = new THREE.PerspectiveCamera(PREVIEW.fov, 1, 0.05, 8);
  camera.position.set(...from);
  camera.lookAt(...at);
  const pan = new Pan();
  const r = 0.11;
  const cake = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        [0.0001, -0.007],
        [r - 0.005, -0.007],
        [r, 0],
        [r - 0.005, 0.007],
        [0.0001, 0.007],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      36,
    ),
    new THREE.MeshStandardMaterial({
      roughness: 0.7,
      map: painted(64, 64, g => {
        // Brown but for the edge of it, which is where v is a half.
        const way = g.createLinearGradient(0, 0, 0, 64);
        way.addColorStop(0, "#b9702c");
        way.addColorStop(0.38, "#d1883a");
        way.addColorStop(0.45, "#f6dfa6");
        way.addColorStop(0.55, "#f6dfa6");
        way.addColorStop(0.62, "#d1883a");
        way.addColorStop(1, "#c27a30");
        g.fillStyle = way;
        g.fillRect(0, 0, 64, 64);
      }),
    }),
  );
  scene.add(pan.group, cake);
  let time = 0;
  const step = (dt: number): void => {
    time = (time + dt) % (air + rests);
    const t = Math.min(1, time / air);
    const late = time - air - rests + 0.14;
    // Down a little first, and then up with it.
    pan.to.up = late > 0 ? -0.12 : t < 0.3 ? 0.4 * (1 - t / 0.3) : 0;
    pan.step(Math.max(0.001, dt));
    cake.position.set(0, 0.009 + 4 * high * t * (1 - t), 0);
    cake.rotation.x = Math.PI * t;
  };
  const target = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    samples: 4,
  });
  return {scene, camera, target, step};
}

/** A pint on the bar, settling: over and over. */
function pintScene(): Card {
  const {which, from, at, each} = PREVIEW.pint;
  const scene = new THREE.Scene();
  scene.background = painted(128, 128, g => {
    const dark = g.createLinearGradient(0, 0, 0, 128);
    dark.addColorStop(0, "#3a1a10");
    dark.addColorStop(0.7, "#7a3f1e");
    dark.addColorStop(1, "#2a120a");
    g.fillStyle = dark;
    g.fillRect(0, 0, 128, 128);
    for (let k = 0; k < 14; k++) {
      const [x, y] = [(k * 37) % 128, 14 + ((k * 23) % 60)];
      const lamp = g.createRadialGradient(x, y, 0, x, y, 9);
      lamp.addColorStop(0, "rgba(255,205,120,0.55)");
      lamp.addColorStop(1, "rgba(255,205,120,0)");
      g.fillStyle = lamp;
      g.fillRect(x - 9, y - 9, 18, 18);
    }
  });
  const pint = new Pint(which);
  const bar = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({color: 0x4a1d10}),
  );
  bar.position.y = -0.001;
  scene.add(bar, pint.group);
  const camera = new THREE.PerspectiveCamera(PREVIEW.fov, 1, 0.05, 5);
  camera.position.set(...from);
  camera.lookAt(...at);
  const levels = new Levels(which);
  levels.lean(0);
  const stout = new Stout();
  let time = Infinity;
  const step = (dt: number): void => {
    time += dt;
    if (time > each) {
      time = 0;
      stout.beer = 0.86;
      stout.gas = 0.045;
      stout.head = 0.055;
      stout.still = 0;
    }
    stout.step(dt, 0, 0, 0, 1);
    const {full, head, cloud} = stout;
    pint.show(
      {
        top: levels.at(full),
        under: levels.at(full - head),
        bottom: 0.011,
        cloud,
        stir: 0,
        coarse: 0,
        swing: 0,
      },
      dt,
    );
  };
  step(0);
  const target = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    samples: 4,
  });
  return {scene, camera, target, step};
}

/** Harry, sat looking up at whoever it is with his tail going, and bubbles. */
async function groomScene(): Promise<Card> {
  const {which, from, at, bubbles} = PREVIEW.groom;
  const scene = new THREE.Scene();
  scene.background = painted(8, 128, g => {
    const wall = g.createLinearGradient(0, 0, 0, 128);
    wall.addColorStop(0, "#d9bfe6");
    wall.addColorStop(0.62, "#ecdcf3");
    wall.addColorStop(0.64, "#d8d3cc");
    wall.addColorStop(1, "#b9b3ab");
    g.fillStyle = wall;
    g.fillRect(0, 0, 8, 128);
  });
  const key = new THREE.DirectionalLight(0xfff3e0, PREVIEW.sun);
  key.position.set(1.5, 3, 3);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xa79cb0, PREVIEW.sky), key);
  const camera = new THREE.PerspectiveCamera(PREVIEW.fov, 1, 0.05, 8);
  camera.position.set(...from);
  camera.lookAt(...at);

  // Nowhere for it to go and nobody to keep off.
  const yard: Yard = {
    cats: [],
    floor: () => 0,
    *way() {
      return null;
    },
    things: () => [],
  };
  const who = DOGS.all.find(d => d.name === which)!;
  const dog = new Dog(
    {...who, at: [0, 0]},
    YORKIE,
    yard,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: hairs(),
      alphaTest: DOGS.fur.cut,
      roughness: 0.93,
      side: THREE.DoubleSide,
    }),
    new THREE.MeshStandardMaterial({color: 0x0d0a09, roughness: 0.16}),
    1,
  );
  // All of it at once would be a stop, with the town already going.
  const growing = dog.grow();
  while (!growing.next().done) {
    await new Promise(done => setTimeout(done, 30));
  }
  scene.add(dog.group);

  const film = painted(64, 64, g => {
    const ball = g.createRadialGradient(32, 32, 10, 32, 32, 30);
    ball.addColorStop(0, "rgba(255,255,255,0.12)");
    ball.addColorStop(0.8, "rgba(190,225,255,0.4)");
    ball.addColorStop(0.95, "rgba(255,255,255,0.95)");
    ball.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = ball;
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.arc(22, 21, 4.5, 0, 7);
    g.fill();
  });
  const balls = Array.from({length: bubbles}, (_, k) => {
    const ball = new THREE.Sprite(
      new THREE.SpriteMaterial({map: film, depthWrite: false}),
    );
    ball.scale.setScalar(0.045 + 0.05 * ((k * 0.37) % 1));
    scene.add(ball);
    return ball;
  });
  const feet = new THREE.Vector3(from[0], 0, from[2]);
  dog.act("sit", true);
  let time = 0;
  const step = (dt: number): void => {
    time += dt;
    dog.face(feet.x, feet.z, dt);
    dog.settle(feet, 0, Infinity, dt);
    balls.forEach((ball, k) => {
      const up = (time * (0.16 + 0.05 * (k % 3)) + k * 0.31) % 1;
      const x = ((k * 0.618) % 1) * 1.3 - 0.65;
      ball.position.set(
        x + 0.04 * Math.sin(time * 1.6 + k),
        up * 0.95 - 0.05,
        k % 2 ? 0.3 : -0.35,
      );
      ball.material.opacity = Math.min(1, up * 8, (1 - up) * 5);
    });
  };
  // Sat down already the first time it is seen.
  for (let k = 0; k < 60; k++) {
    step(1 / 30);
  }
  const target = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    samples: 4,
  });
  return {scene, camera, target, step};
}

export class Previews {
  private readonly made = new Map<Experience, Card>();
  private readonly buttons = new Map<Experience, HTMLElement>();
  private readonly lens = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly sheet: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly list: HTMLElement | null;
  private shown = 0;
  /** What a still of each goes on, in its button. */
  private readonly stills = new Map<Experience, HTMLCanvasElement>();
  /** They are still, as the list is being pushed or has only just stopped. */
  private held = false;
  private touched = false;
  private moved = 0;
  private readonly still = matchMedia("(prefers-reduced-motion: reduce)");

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly hud: HTMLElement,
  ) {
    this.list = hud.querySelector<HTMLElement>(".k-tries");
    for (const {id} of EXPERIENCES) {
      const button = hud.querySelector<HTMLElement>(`[data-try="${id}"]`);
      if (button) {
        this.buttons.set(id, button);
        const canvas = document.createElement("canvas");
        button.prepend(canvas);
        this.stills.set(id, canvas);
      }
    }
    this.watch();
    this.sheet = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          picture: {value: null},
          // Its middle and half its size, of the whole screen from -1 to 1;
          // half its size and how round its corners are, in points.
          place: {value: new THREE.Vector4()},
          box: {value: new THREE.Vector3()},
          shown: {value: 0},
          // How far over and under its middle the list is cut off, and how much
          // of each end of that fades, in points.
          ends: {value: new THREE.Vector4()},
          // 1 for a still of it, which the page shows and not the canvas: so it
          // is in the page's colors, with the border on.
          still: {value: 0},
        },
        // A still is drawn upside down, as that is the way up it is read.
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          uniform vec4 place;
          varying vec2 vAt;
          void main() {
            vAt = position.xy;
            gl_Position = vec4(place.xy + position.xy * place.zw, 0.0, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D picture;
          uniform vec3 box;
          uniform float shown;
          uniform vec4 ends;
          uniform float still;
          varying vec2 vAt;
          void main() {
            vec2 q = abs(vAt * box.xy) - box.xy + box.z;
            float off = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - box.z;
            // Darker along the bottom, for the name to be read on.
            float dark = 0.62 * smoothstep(0.0, -1.0, vAt.y);
            vec3 c = texture2D(picture, vAt * 0.5 + 0.5).rgb;
            float up = vAt.y * box.y;
            vec2 left = clamp(vec2(ends.x - up, ends.y + up) / ends.zw, 0.0, 1.0);
            gl_FragColor = vec4(c * (1.0 - dark), left.x * left.y *
              shown * (1.0 - smoothstep(-0.7, 0.3, off)));
            #include <colorspace_fragment>
            if (still > 0.5) {
              c = clamp(c * (1.0 - dark), 0.0, 1.0);
              c = mix(1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, c * 12.92,
                vec3(lessThan(c, vec3(0.0031308))));
              gl_FragColor =
                vec4(mix(c, vec3(1.0), 0.55 * smoothstep(-2.5, -1.5, off)), 1.0);
            }
          }`,
      }),
    );
    this.sheet.frustumCulled = false;
    // Now, or the first finger on the list would wait for it. What it is drawn on
    // matters to it: see `takeStills`.
    const page = new THREE.WebGLRenderTarget(1, 1, {depthBuffer: false});
    renderer.setRenderTarget(page);
    void renderer
      .compileAsync(this.sheet, this.lens)
      .then(() => page.dispose());
    renderer.setRenderTarget(null);
    this.add("horse", horseScene());
    this.add("pint", pintScene());
    this.add("balloon", balloonScene());
    this.add("boat", boatScene());
  }

  /** Once it is known what the kart looks like. Its button comes with it. */
  kart(model: THREE.Object3D): void {
    const {kart} = PREVIEW;
    this.add(
      "kart",
      drivingScene(model, kart, "road", KART.wheels, [2.5, 1.9]),
    );
  }

  /** The same for the rally car that is on its button. */
  rally(model: THREE.Object3D): void {
    const {rally} = PREVIEW;
    const {spec} = RALLY.cars.find(c => c.id === rally.which)!;
    this.add(
      "rally",
      drivingScene(model, rally, "gravel", spec.wheels, [5, 2.9]),
    );
  }

  /** And for the bicycle that is. */
  cycle(model: THREE.Object3D): void {
    this.add("cycle", cyclingScene(model));
  }

  /** The dog takes a while to make, so its button comes when it is done. */
  async groom(): Promise<void> {
    this.add("groom", await groomScene());
  }

  fair(): void {
    this.add("fair", fairScene());
  }

  cook(): void {
    this.add("cook", cookScene());
  }

  private add(id: Experience, scene: Card): void {
    const {renderer} = this;
    this.made.set(id, scene);
    // Now, or the first time they came out would stick. It matters to it what
    // they will be drawn on.
    renderer.setRenderTarget(scene.target);
    void renderer.compileAsync(scene.scene, scene.camera);
    renderer.setRenderTarget(null);
    this.buttons.get(id)?.removeAttribute("hidden");
  }

  /**
   * The names are scrolled by the browser, as smoothly as the screen can go, but
   * the pictures are only ever where they were when the town was last drawn. On
   * a phone having a hard time of it that was half a button behind. So from when
   * a finger goes down on the list until it has stopped, each button has a still
   * of its picture in it, which goes with it.
   */
  private watch(): void {
    const {list} = this;
    const quiet = {passive: true, capture: true};
    list?.addEventListener(
      "touchstart",
      () => {
        this.touched = true;
        this.hold();
      },
      quiet,
    );
    for (const kind of ["touchend", "touchcancel"] as const) {
      list?.addEventListener(
        kind,
        e => {
          this.touched = e.targetTouches.length > 0;
          this.moved = performance.now();
        },
        quiet,
      );
    }
    for (const kind of ["wheel", "scroll"] as const) {
      list?.addEventListener(
        kind,
        () => {
          this.moved = performance.now();
          this.hold();
        },
        quiet,
      );
    }
  }

  private hold(): void {
    const {list} = this;
    if (
      this.held ||
      !list ||
      !this.hud.classList.contains(HUD.open) ||
      getComputedStyle(list).overflowY !== "auto" ||
      list.scrollHeight <= list.clientHeight
    ) {
      return;
    }
    this.held = true;
    this.takeStills();
    list.classList.add(HUD.still);
  }

  /** All in one picture, as it is the asking for one back that takes the time. */
  private takeStills(): void {
    const {renderer, sheet} = this;
    const all = [...this.made].flatMap(([id, card]) => {
      const button = this.buttons.get(id);
      const canvas = this.stills.get(id);
      return button?.offsetWidth && canvas ? [{card, button, canvas}] : [];
    });
    if (all.length === 0) {
      return;
    }
    // Those that are scrolled out of sight have not been drawn lately.
    all.forEach(({card, button}) => this.take(card, button));
    const wide = Math.max(...all.map(({card}) => card.target.width));
    const tall = Math.max(...all.map(({card}) => card.target.height));
    const page = new THREE.WebGLRenderTarget(wide, tall * all.length, {
      depthBuffer: false,
    });
    const u = sheet.material.uniforms;
    u.still.value = 1;
    u.place.value.set(0, 0, 1, -1);
    const kept = renderer.autoClear;
    renderer.autoClear = false;
    all.forEach(({card: {target}, button}, i) => {
      u.picture.value = target.texture;
      u.box.value.set(
        button.offsetWidth / 2,
        button.offsetHeight / 2,
        HUD.round,
      );
      page.viewport.set(0, i * tall, target.width, target.height);
      renderer.setRenderTarget(page);
      renderer.render(sheet, this.lens);
    });
    renderer.autoClear = kept;
    renderer.setRenderTarget(null);
    u.still.value = 0;
    all.forEach(({card: {target}, canvas}, i) => {
      const {width, height} = target;
      const dots = new Uint8ClampedArray(width * height * 4);
      renderer.readRenderTargetPixels(page, 0, i * tall, width, height, dots);
      canvas.width = width;
      canvas.height = height;
      canvas
        .getContext("2d")
        ?.putImageData(new ImageData(dots, width, height), 0, 0);
    });
    page.dispose();
  }

  /** One of them, as big as its button. */
  private take({scene, camera, target, paints}: Card, on: HTMLElement): void {
    const {renderer} = this;
    paints?.forEach(one => one.seenFrom(0));
    const {offsetWidth, offsetHeight} = on;
    const sharp = Math.min(2, window.devicePixelRatio);
    target.setSize(offsetWidth * sharp, offsetHeight * sharp);
    camera.aspect = offsetWidth / offsetHeight;
    const {over, by} = PREVIEW.aside;
    const aside = camera.aspect > over ? -by * offsetWidth : 0;
    camera.setViewOffset(
      offsetWidth,
      offsetHeight,
      aside,
      0,
      offsetWidth,
      offsetHeight,
    );
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
  }

  /** Whether the stills are what there is to see. */
  private stilled(): boolean {
    const shut = this.shown === 0;
    if (this.held) {
      const over =
        !this.touched && performance.now() - this.moved > PREVIEW.settles;
      this.held = !shut && !over;
      // They stay for one more, until the moving ones are there behind them.
    } else {
      this.list?.classList.remove(HUD.still);
    }
    return this.held;
  }

  /** Where the list of them is cut off, and how much of each end fades. The
   *  page does it to the names and the borders, but these are behind it. */
  private listed(): {
    top: number;
    bottom: number;
    above: number;
    below: number;
  } {
    const {list} = this;
    if (!list || getComputedStyle(list).overflowY !== "auto") {
      // They are all on the screen.
      return {top: -1e5, bottom: 1e5, above: 0, below: 0};
    }
    const {scrollTop, scrollHeight, clientHeight} = list;
    const fringe = (more: number): number =>
      Math.min(PREVIEW.fringe, Math.max(0, more));
    const above = fringe(scrollTop);
    const below = fringe(scrollHeight - clientHeight - scrollTop);
    list.style.setProperty("--above", `${above}px`);
    list.style.setProperty("--below", `${below}px`);
    const {top, bottom} = list.getBoundingClientRect();
    return {top, bottom, above, below};
  }

  /** Over the top of the town, last of all. */
  draw(dt: number): void {
    const {renderer, hud, sheet} = this;
    const open = hud.classList.contains(HUD.open);
    this.shown = open
      ? Math.min(1, this.shown + dt / PREVIEW.fades[0])
      : Math.max(0, this.shown - dt / PREVIEW.fades[1]);
    const stilled = this.stilled();
    if (this.shown === 0) {
      return;
    }
    const all = renderer.domElement.getBoundingClientRect();
    const list = this.listed();
    if (stilled) {
      return;
    }
    for (const [id, card] of this.made) {
      const button = this.buttons.get(id);
      if (!button || button.offsetWidth === 0) {
        continue;
      }
      // Wherever it has sprung to by now, and however small it is yet.
      const at = button.getBoundingClientRect();
      if (at.bottom <= list.top || at.top >= list.bottom) {
        continue;
      }
      if (open && !this.still.matches) {
        card.step(dt);
      }
      this.take(card, button);
      const u = sheet.material.uniforms;
      u.picture.value = card.target.texture;
      u.shown.value = this.shown;
      u.place.value.set(
        ((at.left + at.width / 2 - all.left) / all.width) * 2 - 1,
        1 - ((at.top + at.height / 2 - all.top) / all.height) * 2,
        at.width / all.width,
        at.height / all.height,
      );
      u.box.value.set(
        at.width / 2,
        at.height / 2,
        (HUD.round * at.width) / button.offsetWidth,
      );
      const middle = at.top + at.height / 2;
      u.ends.value.set(
        middle - list.top,
        list.bottom - middle,
        // Never nothing, as it is divided by.
        Math.max(0.01, list.above),
        Math.max(0.01, list.below),
      );
      const kept = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(sheet, this.lens);
      renderer.autoClear = kept;
    }
  }
}
