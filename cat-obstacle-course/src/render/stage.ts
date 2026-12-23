import * as THREE from "three";
import {RoomEnvironment} from "three/examples/jsm/environments/RoomEnvironment.js";
import {CAMERA, HOUSE, SHADOW} from "../config";
import type {PaceLevel} from "../core/pace";
import {cheaperShadows} from "./shadows";

cheaperShadows();

/** The renderer, the scene, the camera and the light. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private shadowEvery = 1;
  private drawn = 0;
  private readonly sun: THREE.DirectionalLight;

  constructor(host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({antialias: true});
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    // Rolls bright things off gently and leaves the colours alone, which the
    // filmic curves do not.
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    host.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(HOUSE.fog);
    this.scene.fog = new THREE.Fog(HOUSE.fog, HOUSE.fogNear, HOUSE.fogFar);
    this.camera = new THREE.PerspectiveCamera(
      CAMERA.fov,
      1,
      CAMERA.near,
      CAMERA.far,
    );

    // Light from a whole room rather than from nowhere: it is what the tiles,
    // the taps and the cat's eyes have to reflect.
    const baker = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = baker.fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;
    this.scene.environmentIntensity = 0.62;
    baker.dispose();
    this.scene.add(new THREE.HemisphereLight(0xfff6e8, 0xc49c74, 1.05));
    this.sun = new THREE.DirectionalLight(0xffe6bf, 2.25);
    this.sun.castShadow = true;
    this.sun.shadow.bias = SHADOW.bias;
    this.sun.shadow.normalBias = SHADOW.normalBias;
    const box = this.sun.shadow.camera;
    box.left = box.bottom = -SHADOW.extent;
    box.right = box.top = SHADOW.extent;
    box.near = 1;
    box.far = 60;
    this.scene.add(this.sun, this.sun.target);

    this.resize();
    window.addEventListener("resize", this.resize);
  }

  /** Steep, so a jumping cat's shadow stays nearly underneath it: that is how
   *  you see where you are going to land. */
  followSun(x: number, z: number, floor = 0): void {
    // Whole units, or the edges of every shadow shimmer as the box slides.
    const at = Math.round(z - 5);
    this.sun.target.position.set(Math.round(x * 0.5), floor, at);
    this.sun.position.set(this.sun.target.position.x + 7, floor + 28, at + 6);
  }

  /** How much to draw, for the sake of older tablets. */
  setPace({sharp, shadowMap, shadowEvery}: PaceLevel): void {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, sharp));
    this.shadowEvery = shadowEvery;
    const {shadow} = this.sun;
    if (shadow.mapSize.x !== shadowMap) {
      shadow.mapSize.set(shadowMap, shadowMap);
      // Made again at the new size the next time it is drawn.
      shadow.map?.dispose();
      shadow.map = null;
    }
    this.drawn = 0;
  }

  resize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    const rad = Math.PI / 180;
    const needed =
      (2 * Math.atan(Math.tan((CAMERA.minHorizontalFov * rad) / 2) / (w / h))) /
      rad;
    this.camera.fov = Math.max(CAMERA.fov, needed);
    this.camera.updateProjectionMatrix();
  };

  render(): void {
    const shadows = this.drawn++ % this.shadowEvery === 0;
    this.renderer.shadowMap.needsUpdate = shadows;
    if (!shadows) {
      // Three moves the bones of an animal once for each new frame, and starts
      // the new frame just before the shadows. Without them it thinks they
      // have been moved already, and leaves the body behind the face.
      this.renderer.info.render.frame++;
    }
    this.renderer.render(this.scene, this.camera);
  }
}
