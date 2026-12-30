import * as THREE from "three";
import {OUTFIT, PREVIEW} from "../config";
import {Look, OUTFITS} from "../person/look";
import {Doing, Person} from "../person/person";

// A picture of the person in each of the riding outfits, for the cards they
// are picked from. They are taken once, and again only if what the person
// looks like has changed.

/** Light as it is worked out, to light as a screen wants it. */
const SCREEN = Uint8ClampedArray.from({length: 256}, (_, n) => {
  const c = n / 255;
  return 255 * (c < 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
});

export class Portraits {
  private made: ReadonlyArray<string> = [];
  private look: Look | null = null;

  constructor(private readonly renderer: THREE.WebGLRenderer) {}

  /** `doing` is only for somebody to be doing something: they are stood still
   *  to have it taken. */
  of(look: Look, doing: Doing): ReadonlyArray<string> {
    if (look !== this.look) {
      this.look = look;
      this.made = this.take(look, doing);
    }
    return this.made;
  }

  private take(look: Look, doing: Doing): Array<string> {
    const {renderer} = this;
    const [wide, tall] = OUTFIT.picture;
    const target = new THREE.WebGLRenderTarget(wide, tall, {samples: 4});
    const camera = new THREE.PerspectiveCamera(
      OUTFIT.fov,
      wide / tall,
      // No nearer than need be, or what is under their clothes comes through.
      2,
      50,
    );
    camera.position.set(...OUTFIT.from);
    camera.lookAt(...OUTFIT.at);
    const scene = new THREE.Scene();
    // Too far off to be seen, but with it the graphics card can use what it
    // already has for the horse on its button.
    scene.fog = new THREE.Fog(PREVIEW.haze, 40, 50);
    const sun = new THREE.DirectionalLight(0xfff2dc, OUTFIT.sun);
    sun.position.set(2, 2.6, 5);
    scene.add(sun, new THREE.HemisphereLight(0xdcecff, 0x9a958a, OUTFIT.sky));

    const person = new Person(look);
    scene.add(person.group);
    const stood: Doing = {
      ...doing,
      feet: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      size: 1,
      way: "foot",
      // They look back at the camera, which is south of them.
      yaw: Math.PI + OUTFIT.turned,
      landed: Infinity,
      ready: false,
      skid: false,
      hop: 0,
      sprint: 0,
      slip: 0,
      tuck: 0,
      falls: false,
    };
    const plain = new Map<THREE.Material, THREE.Material>();
    const dots = new Uint8Array(wide * tall * 4);
    const canvas = document.createElement("canvas");
    canvas.width = wide;
    canvas.height = tall;
    const g = canvas.getContext("2d")!;
    const clear = renderer.getClearColor(new THREE.Color());
    const alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    const pictures = OUTFITS.map(outfit => {
      person.dressFor(outfit, true);
      for (let k = 0; k < 40; k++) {
        person.update(stood, 1 / 30);
      }
      person.group.traverse(o => {
        if (o instanceof THREE.Mesh) {
          // A copy leaves behind the light and weather of the town.
          const was = o.material as THREE.MeshStandardMaterial;
          let made = plain.get(was);
          if (!made) {
            made = was.clone();
            made.defines = {STANDARD: ""};
            plain.set(was, made);
            plain.set(made, made);
          }
          o.material = made;
        }
      });
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, wide, tall, dots);
      const picture = g.createImageData(wide, tall);
      for (let y = 0; y < tall; y++) {
        // The bottom row comes first.
        const from = (tall - 1 - y) * wide * 4;
        for (let k = 0; k < wide * 4; k += 4) {
          const a = dots[from + k + 3];
          const to = y * wide * 4 + k;
          for (let c = 0; c < 3; c++) {
            // At the edges it is already mixed with the nothing behind it.
            const c0 = a ? (dots[from + k + c] * 255) / a : 0;
            picture.data[to + c] = SCREEN[Math.min(255, Math.round(c0))];
          }
          picture.data[to + 3] = a;
        }
      }
      g.putImageData(picture, 0, 0);
      return canvas.toDataURL();
    });
    renderer.setRenderTarget(null);
    renderer.setClearColor(clear, alpha);
    person.group.traverse(o => {
      if (o instanceof THREE.Mesh) {
        (o.geometry as THREE.BufferGeometry).dispose();
      }
    });
    for (const m of new Set(plain.values())) {
      (m as THREE.MeshStandardMaterial).map?.dispose();
      m.dispose();
    }
    target.dispose();
    return pictures;
  }
}
