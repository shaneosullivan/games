import * as THREE from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {FUR, SHOP} from "../config";
import {coat, layer} from "../dog/dog";
import {furLook} from "../dog/fur";
import {ropesFrom} from "../dog/ropes";
import {Kit, material, type Stuff} from "../render/kit";
import {Stage} from "../render/stage";
import {INK} from "../shop/ink";
import {type About, HAIR, NAMES, shiny} from "./pack";

/** How a dog is shown off. Radians, and seconds. */
const SHOW = {
  /** How fast it goes round by itself, and how much a finger turns it. */
  spin: 0.5,
  drag: 5,
  /** How long it stays where it was put. */
  wait: 1.4,
  tilt: 0.16,
  low: -0.02,
  high: 0.8,
} as const;

const V = THREE.Vector3;

/** Somebody's dog, on a table that goes round. */
export class Show {
  readonly stage: Stage;
  /** Off, to drive it by hand from the console. */
  running = true;
  private readonly table = new THREE.Group();
  private bones: Record<string, THREE.Object3D> = {};
  private jaw = 0;
  private shells: THREE.InstancedBufferGeometry | null = null;
  private readonly tall = {dog: 1, wide: 1};
  private yaw = 0.6;
  private tilt: number = SHOW.tilt;
  private rest = 9;
  private held: {id: number; x: number; y: number} | null = null;
  private time = 0;
  private then = 0;
  private slow = 0;
  private level = 0;
  private readonly look = furLook();

  constructor(parent: HTMLElement) {
    this.stage = new Stage(parent);
    const {scene} = this.stage;
    const top = new Kit();
    top.tube([0, -0.03, 0], 0.92, 0.06, INK.pink);
    top.of("shiny").ring([0, -0.03, 0], 0.92, 0.04, INK.yellow, Math.PI / 2);
    this.table.add(top.build());
    this.table.position.y = SHOP.table;
    const room = new Kit();
    room.tube([0, SHOP.table / 2 - 0.03, 0], 0.4, SHOP.table, INK.pink, 0.34);
    room.box([0, -0.05, 0], [24, 0.1, 24], INK.glassPale, 0.01);
    scene.add(this.table, room.build());
    this.stage.shine(0, SHOP.table);
    this.listen(this.stage.renderer.domElement);
    const tick = (now: number): void => {
      requestAnimationFrame(tick);
      const dt = Math.min(0.25, (now - this.then) / 1000);
      this.then = now;
      if (this.running) {
        this.pace(dt);
        this.update(Math.min(0.05, dt));
        this.stage.render();
      }
    };
    requestAnimationFrame(tick);
  }

  /** Grows the hair back on a saved dog, and stands it on the table. */
  async bring(model: ArrayBuffer): Promise<About> {
    const {scene} = await new GLTFLoader().parseAsync(model, "");
    const skin = scene.getObjectByName(NAMES.coat) as THREE.SkinnedMesh;
    const dog = skin.parent!;
    const about = dog.userData as About;
    const {look} = this;
    look.uCurl.value = about.curl;
    look.uDrape.value = about.drape;
    look.uCords.value = about.cords;
    const geo = skin.geometry;
    for (const name of HAIR) {
      geo.setAttribute(name, geo.getAttribute(`_${name}`));
      geo.deleteAttribute(`_${name}`);
    }
    const {skeleton} = skin;
    const grown = coat(geo, look);
    this.shells = grown.shells;
    layer(grown.shells, FUR.layers[this.level]);
    const wear: Array<THREE.SkinnedMesh> = [grown.skin, grown.fur];
    const lines = scene.getObjectByName(NAMES.ropes);
    if (lines instanceof THREE.LineSegments) {
      wear.push(ropesFrom(lines.geometry, look));
      lines.removeFromParent();
    }
    skin.removeFromParent();
    dog.traverse(o => {
      this.bones[o.name] = o;
      if (o instanceof THREE.Mesh) {
        const stuff = (o.material as THREE.Material).name;
        if (["paint", "shiny", "metal", "flat"].includes(stuff)) {
          o.material = material(stuff as Stuff);
          o.castShadow = o.receiveShadow = true;
        } else {
          shiny(o.material as THREE.Material);
        }
      }
    });
    for (const mesh of wear) {
      mesh.bind(skeleton, new THREE.Matrix4());
      dog.add(mesh);
    }
    this.jaw = this.bones.jaw.rotation.x;
    this.measure(geo, dog.scale.x);
    this.table.add(dog);
    return about;
  }

  private measure(geo: THREE.BufferGeometry, size: number): void {
    const {position: p, hair} = geo.attributes;
    let tall = 0;
    let wide = 0;
    for (let i = 0; i < p.count; i++) {
      tall = Math.max(tall, p.getY(i) + hair.getX(i) * 0.7);
      wide = Math.max(wide, Math.abs(p.getZ(i)) + hair.getX(i) * 0.5);
    }
    // A hat or a pair of wings goes further than the dog does.
    this.tall.dog = tall * size * 1.16;
    this.tall.wide = wide * size * 2;
  }

  private listen(canvas: HTMLElement): void {
    canvas.addEventListener("pointerdown", event => {
      canvas.setPointerCapture(event.pointerId);
      this.held = {id: event.pointerId, x: event.clientX, y: event.clientY};
    });
    canvas.addEventListener("pointermove", event => {
      const {held} = this;
      if (held?.id !== event.pointerId) {
        return;
      }
      const {clientX: x, clientY: y} = event;
      this.yaw += ((x - held.x) / window.innerWidth) * SHOW.drag;
      this.tilt = THREE.MathUtils.clamp(
        this.tilt + ((y - held.y) / window.innerHeight) * 1.8,
        SHOW.low,
        SHOW.high,
      );
      held.x = x;
      held.y = y;
      this.rest = 0;
    });
    for (const over of ["pointerup", "pointercancel"] as const) {
      canvas.addEventListener(over, () => (this.held = null));
    }
  }

  /** As in the shop: less hair, for a tablet that cannot keep up. */
  private pace(dt: number): void {
    if (dt >= 0.25 || !this.shells) {
      return;
    }
    this.slow += (dt - this.slow) * 0.03;
    if (this.slow > FUR.slow && this.level < FUR.layers.length - 1) {
      this.level++;
      this.slow = 0;
      layer(this.shells, FUR.layers[this.level]);
      this.stage.setSharp(FUR.sharp[this.level]);
    }
  }

  update(dt: number): void {
    this.time += dt;
    const {time: t, bones, stage, tall} = this;
    this.look.uTime.value = t;
    this.rest += this.held ? 0 : dt;
    // Off again gently, once it has been let go of for a bit.
    this.yaw +=
      dt *
      SHOW.spin *
      THREE.MathUtils.smoothstep(this.rest, SHOW.wait, SHOW.wait + 1);
    this.table.rotation.y = this.yaw;
    if (bones.jaw) {
      bones.jaw.rotation.x = this.jaw + Math.sin(t * 9) * 0.02;
      bones.chest.rotation.x = Math.sin(t * 2.1) * 0.008;
      bones.head.rotation.z = Math.sin(t * 0.63) * Math.sin(t * 0.29) * 0.16;
      bones.head.rotation.y = Math.sin(t * 0.41) * 0.18;
      for (let i = 0; i < 6; i++) {
        bones[`tail${i}`].rotation.y =
          Math.sin(t * 9 - i * 0.55) * 0.3 * (i === 0 ? 1 : 0.42);
      }
    }
    const away =
      stage.distance(tall.wide * 1.1 + 0.3, tall.dog + 0.5) + tall.wide * 0.3;
    const y = SHOP.table + tall.dog * 0.46;
    stage.camera.position.set(
      0,
      y + Math.sin(this.tilt) * away,
      Math.cos(this.tilt) * away,
    );
    stage.centre(1);
    stage.camera.lookAt(new V(0, y, 0));
  }
}
