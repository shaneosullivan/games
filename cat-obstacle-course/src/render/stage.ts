import * as THREE from "three";
import {RoomEnvironment} from "three/examples/jsm/environments/RoomEnvironment.js";
import {CAFE, CAMERA, HOUSE, LIGHT, SHADOW} from "../config";
import type {PaceLevel} from "../core/pace";
import {drawPlainly} from "./plain";
import {cheaperShadows} from "./shadows";

cheaperShadows();

/** The renderer, the scene, the camera and the light. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private readonly sun: THREE.DirectionalLight;

  constructor(host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({antialias: true});
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Rolls bright things off gently and leaves the colours alone, which the
    // filmic curves do not.
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = LIGHT.exposure;
    host.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(HOUSE.fog);
    this.scene.fog = new THREE.Fog(HOUSE.fog, HOUSE.fogNear, HOUSE.fogFar);
    this.camera = new THREE.PerspectiveCamera(
      CAMERA.fov,
      1,
      CAMERA.near,
      CAMERA.far,
    );

    this.scene.add(
      new THREE.HemisphereLight(LIGHT.above, LIGHT.ground, LIGHT.sky),
    );
    this.sun = new THREE.DirectionalLight(LIGHT.sunColour, LIGHT.sun);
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

  /** Brings the fog in, from none to as thick as it gets. */
  setMist(thick: number): void {
    const fog = this.scene.fog as THREE.Fog;
    const {fogNear, fogFar} = HOUSE;
    fog.near = fogNear + (CAFE.fogNear - fogNear) * thick;
    fog.far = fogFar + (CAFE.fogFar - fogFar) * thick;
  }

  followSun(x: number, z: number, floor = 0): void {
    // Whole units, or the edges of every shadow shimmer as the box slides.
    const at = Math.round(z - 5);
    this.sun.target.position.set(Math.round(x * 0.5), floor, at);
    this.sun.position.set(...LIGHT.sunFrom).add(this.sun.target.position);
  }

  /** How much to draw, for the sake of older tablets. */
  setPace({sharp, shadowMap, plain}: PaceLevel): void {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, sharp));
    drawPlainly(plain);
    this.renderer.shadowMap.enabled = this.sun.castShadow = !plain;
    if (plain) {
      return;
    }
    this.scene.environment ??= this.room();
    const {shadow} = this.sun;
    if (shadow.mapSize.x !== shadowMap) {
      shadow.mapSize.set(shadowMap, shadowMap);
      // Made again at the new size the next time it is drawn.
      shadow.map?.dispose();
      shadow.map = null;
    }
  }

  /** Light from a whole room rather than from nowhere: it is what the tiles,
   *  the taps and the cat's eyes have to reflect. Slow to make, so an old
   *  tablet that will not use it never does. */
  private room(): THREE.Texture {
    const baker = new THREE.PMREMGenerator(this.renderer);
    const {texture} = baker.fromScene(new RoomEnvironment(), 0.04);
    baker.dispose();
    this.scene.environmentIntensity = 0.62;
    return texture;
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
    this.renderer.render(this.scene, this.camera);
  }
}
