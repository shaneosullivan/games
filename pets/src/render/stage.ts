import * as THREE from "three";
import {RoomEnvironment} from "three/examples/jsm/environments/RoomEnvironment.js";
import {Brush} from "./brush";
import {CAMERA, FUR} from "../config";

/** The renderer, the lights and the camera. */
export class Stage {
  readonly renderer = new THREE.WebGLRenderer({
    // The picture is smoothed before it is painted.
    antialias: false,
    powerPreference: "high-performance",
  });
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.1, 80);
  private readonly sun = new THREE.DirectionalLight(0xffffff, 2.1);
  /** How much of the screen is hidden behind the board, left and bottom. */
  readonly covered = {left: 0, bottom: 0};
  private sharp: number = FUR.sharp[0];
  private readonly brush = new Brush(this.renderer);

  constructor(parent: HTMLElement) {
    const {renderer, scene, sun} = this;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    parent.append(renderer.domElement);
    scene.background = new THREE.Color(0x7fd3f7);
    const maker = new THREE.PMREMGenerator(renderer);
    scene.environment = maker.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.45;
    maker.dispose();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x9fb8c0, 0.95));
    // Inside the room, or the ceiling would be in the way of it.
    sun.castShadow = true;
    const {camera} = sun.shadow;
    camera.left = camera.bottom = -1.4;
    camera.right = camera.top = 1.4;
    camera.near = 0.1;
    camera.far = 5;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.normalBias = 0.02;
    scene.add(sun, sun.target);
    window.addEventListener("resize", () => this.resize());
    this.resize();
  }

  /** The sun shines on whatever is at `x`, and nothing else has a shadow. */
  shine(x: number, y: number): void {
    this.sun.target.position.set(x, y + 0.3, 0);
    this.sun.position.set(x + 0.95, y + 2.2, 1.5);
  }

  setSharp(sharp: number): void {
    this.sharp = sharp;
    this.brush.coarse();
    this.resize();
  }

  resize(): void {
    const {innerWidth: w, innerHeight: h} = window;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.sharp));
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Puts what is being looked at in the middle of what can be seen, by so
   *  much: from 0, not at all, to 1. */
  centre(share: number, wide = 1): void {
    const half = Math.tan((CAMERA.fov * Math.PI) / 360) * wide;
    this.camera.fov = (Math.atan(half) * 360) / Math.PI;
    const {innerWidth: w, innerHeight: h} = window;
    const {left, bottom} = this.covered;
    this.camera.setViewOffset(
      w,
      h,
      (-left / 2) * share,
      (bottom / 2) * share,
      w,
      h,
    );
  }

  /** How far back to stand for something this big to fill what can be seen. */
  distance(wide: number, tall: number): number {
    const {innerWidth: w, innerHeight: h} = window;
    const {left, bottom} = this.covered;
    const t = Math.tan((CAMERA.fov * Math.PI) / 360) * 2;
    return Math.max(tall / t / (1 - bottom / h), wide / t / ((w - left) / h));
  }

  render(): void {
    this.brush.render(this.scene, this.camera);
  }
}
