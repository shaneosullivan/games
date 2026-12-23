import * as THREE from "three";
import {OrbitControls} from "three/examples/jsm/controls/OrbitControls.js";
import {characterToon, wingToon} from "../src/render/materials";
import {loadModels, modelGeometry, type ModelName} from "../src/render/models";
import {createStage, MEADOW_ENV} from "../src/render/stage";

/** See preview.html. */
const query = new URLSearchParams(location.search);
const names = (query.get("show") ?? "bee,queen,babyGrub,babyBee,wasp").split(
  ",",
) as Array<ModelName>;
const turn = THREE.MathUtils.degToRad(Number(query.get("turn") ?? 0));
const pitch = Number(query.get("pitch") ?? 0.25);

document.body.innerHTML = `<div id="app" style="position:fixed;inset:0"></div>`;
const host = document.querySelector<HTMLElement>("#app")!;
const stage = createStage(host);
stage.canvas.style.cssText = "width:100%;height:100%;display:block";
stage.resize();
stage.setEnvironment(MEADOW_ENV);
stage.sun.position.copy(stage.sunOffset);

await loadModels();

// Each one scaled to the same size, side by side.
names.forEach((name, i) => {
  const geometry = modelGeometry(name);
  const sphere = geometry.boundingSphere!;
  const material = name.endsWith("Wing") ? wingToon() : characterToon().clone();
  if (!name.endsWith("Wing")) {
    material.side = name.startsWith("head")
      ? THREE.DoubleSide
      : THREE.FrontSide;
  }
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(sphere.center).negate();
  mesh.castShadow = mesh.receiveShadow = true;
  const spin = new THREE.Group();
  spin.add(mesh);
  spin.scale.setScalar(1 / sphere.radius);
  spin.rotation.y = turn;
  spin.position.x = (i - (names.length - 1) / 2) * 1.75;
  stage.scene.add(spin);
});

const width = names.length * 1.75 + 0.3;
const camera = stage.camera;
camera.fov = 28;
camera.updateProjectionMatrix();
const distance = Math.max(4.4, width / camera.aspect / 0.5);
camera.position.set(0, distance * Math.sin(pitch), distance * Math.cos(pitch));
const orbit = new OrbitControls(camera, stage.canvas);
stage.renderer.setAnimationLoop(() => {
  orbit.update();
  stage.renderer.render(stage.scene, camera);
});
