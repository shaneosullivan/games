import {audit} from "./audit";
import * as THREE from "three";
import townUrl from "./assets/kinsale-town.bin";
import {Joystick} from "../../shared/touchControls";
import {
  CLOUDS,
  QUALITY,
  Quality,
  TRIM,
  UNREFLECTED,
  VIEW,
  WATER,
} from "./config";
import {FlyCamera} from "./core/flyCamera";
import {air, paintCover} from "./render/air";
import {sendToCard} from "./render/builder";
import {townMaterial} from "./render/lit";
import {Picture} from "./render/picture";
import {Sharpness} from "./render/sharpness";
import {Sun} from "./render/sun";
import {surfaces} from "./render/surfaces";
import {buildHud} from "./ui/hud";
import {buildBuildings} from "./world/buildings";
import {buildFarmGate} from "./world/farmGate";
import {buildFriaryChurch} from "./world/friaryChurch";
import {buildFriaryCourt, courtFloor, digCourt} from "./world/friaryCourt";
import {buildFrontGardens} from "./world/frontGardens";
import {buildGreyhound} from "./world/greyhound";
import {buildBowlingGreen} from "./world/bowlingGreen";
import {buildMunicipalHall} from "./world/municipalHall";
import {buildDesmondCastle} from "./world/desmondCastle";
import {
  buildCommercialHall,
  buildConvent,
  buildMethodist,
  buildTemperance,
} from "./world/townHalls";
import {
  buildBlueHaven,
  buildLongQuayHouse,
  buildPerryville,
} from "./world/townHotels";
import {buildChairmansLane} from "./world/chairmansLane";
import {buildMilkMarket} from "./world/milkMarket";
import {buildCourthouse} from "./world/courthouse";
import {buildGaaGrounds} from "./world/gaaGrounds";
import {buildGlenHouse} from "./world/glenHouse";
import {buildGrass} from "./world/grass";
import {buildGreenery} from "./world/greenery";
import {buildHarbourOffice} from "./world/harbourOffice";
import {buildHopper} from "./world/hopper";
import {buildTouristOffice} from "./world/touristOffice";
import {buildHarbour} from "./world/harbour";
import {buildLandmarks} from "./world/landmarks";
import {heightAt} from "./world/mapData";
import {buildParking} from "./world/parking";
import {standShore} from "./world/shore";
import {buildRoads} from "./world/roads";
import {buildScilly} from "./world/scilly";
import {buildSpaniard} from "./world/spaniard";
import {buildWhiteHouseYard} from "./world/whiteHouseYard";
import {buildTennisClub} from "./world/tennisClub";
import {buildScillyWalk} from "./world/scillyWalk";
import {buildMultose} from "./world/multose";
import {buildParishChurch} from "./world/parishChurch";
import {buildPonds} from "./world/ponds";
import {buildRobinRise} from "./world/robinRise";
import {buildSchoolGrounds} from "./world/schoolGrounds";
import {buildSchoolRoofs, buildSports} from "./world/school";
import {buildSigns} from "./world/signs";
import {solids} from "./world/solids";
import {buildSteps} from "./world/steps";
import {buildStreet} from "./world/street";
import {buildSky, skyLight} from "./world/sky";
import {buildStreets} from "./world/streets";
import {buildTerrain} from "./world/terrain";
import {loadTown} from "./world/town";
import {buildWater, heightTexture} from "./world/water";

// Kinsale: the town, its harbour and the two forts, built from the map.
//
// What is where comes from OpenStreetMap and a public elevation model, boiled
// down by tools/build-map.mjs into one file. Everything here and in world/
// turns that into something to look at.

async function start(): Promise<void> {
  const app = document.getElementById("app");
  if (!app) {
    throw new Error("missing #app element");
  }
  // Holding a finger down is how the stick is used, and on Android that is
  // also how a menu is asked for, over the top of the controls.
  document.addEventListener("contextmenu", e => e.preventDefault());

  // What the device can be asked for. A tablet says it has no mouse.
  const tablet = window.matchMedia("(hover: none)").matches;
  const quality: Quality = tablet ? QUALITY.tablet : QUALITY.high;

  // No smoothing of edges here: that is done in render/picture.ts, on the
  // picture before it is fitted to the screen.
  const renderer = new THREE.WebGLRenderer({
    antialias: false,
    powerPreference: "high-performance",
  });
  app.appendChild(renderer.domElement);
  renderer.info.autoReset = false;
  // A tablet may take the graphics card back while the game is put away. The
  // town is not kept in memory once it is on the card (see `onCard` in
  // render/builder.ts), so there is nothing to put back: build it again.
  // Not if it goes at once, though, or a device that cannot hold the town
  // would load it over and over.
  const began = performance.now();
  renderer.domElement.addEventListener("webglcontextrestored", () => {
    if (performance.now() - began > 60000) {
      location.reload();
    }
  });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(VIEW.fov, 1, VIEW.near, VIEW.far);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  let fly: FlyCamera | null = null;
  const hud = buildHud(
    app,
    place => fly?.lookFrom(...place.from, ...place.at),
    lift => {
      if (fly) {
        fly.lift = lift;
      }
    },
  );

  const {map, land, hedges} = await loadTown(townUrl);
  const {roads: roadHeights, field} = land;
  const shore = standShore(map.ground, land.pieces);
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const stacks = surfaces(renderer, quality.surface);
  townMaterial(stacks);
  paintCover(renderer);
  const sun = new Sun(scene, quality.shadow);
  const sky = buildSky(camera);
  scene.add(sky);
  scene.environment = skyLight(renderer, sky);

  const streets = buildStreets(map, roadHeights, stacks);
  digCourt(map.ground, streets.mask);
  const terrain = buildTerrain(
    map,
    stacks,
    streets.mask,
    shore,
    anisotropy,
    quality,
  );
  const kerbs = streets.kerbs.tiles(townMaterial());
  // The biggest things go to the graphics card as soon as they are made. All
  // of the town in memory at once is more than a phone allows a page.
  sendToCard(renderer, streets.group, kerbs);
  const buildings = buildBuildings(map, streets, quality);
  sendToCard(renderer, buildings.mesh, buildings.fine, buildings.edges);
  const roads = buildRoads(map, roadHeights, streets);
  const greenery = buildGreenery(map, streets, shore, hedges, renderer);
  const harbour = buildHarbour(map);
  const parking = buildParking(map, streets);
  const hopper = buildHopper(streets);
  const harbourOffice = buildHarbourOffice(streets);
  const touristOffice = buildTouristOffice(streets);
  const greyhound = buildGreyhound(streets);
  const milkMarket = buildMilkMarket(streets);
  const chairmansLane = buildChairmansLane(streets);
  const scilly = buildScilly(streets);
  const spaniard = buildSpaniard(streets);
  const tennisClub = buildTennisClub(streets);
  const whiteHouseYard = buildWhiteHouseYard(streets);
  const temperance = buildTemperance(streets);
  const commercialHall = buildCommercialHall(streets);
  const perryville = buildPerryville(streets);
  const blueHaven = buildBlueHaven(streets);
  const lettered = [
    ...buildings.signs,
    ...hopper.signs,
    ...harbourOffice.signs,
    ...touristOffice.signs,
    ...greyhound.signs,
    ...milkMarket.signs,
    ...chairmansLane.signs,
    ...scilly.signs,
    ...spaniard.signs,
    ...whiteHouseYard.signs,
    ...temperance.signs,
    ...commercialHall.signs,
    ...perryville.signs,
    ...blueHaven.signs,
  ];
  scene.add(
    terrain.group,
    streets.group,
    kerbs,
    buildings.mesh,
    buildings.fine,
    buildings.edges,
    buildSigns(lettered, anisotropy),
    buildLandmarks(map),
    roads,
    greenery.group,
    buildStreet(map, streets),
    shore.build(),
    buildScillyWalk(map, streets, shore),
    buildSteps(map, streets),
    buildGlenHouse(map, streets),
    buildFrontGardens(streets),
    buildFarmGate(map, streets),
    buildFriaryCourt(map, streets),
    buildFriaryChurch(streets),
    buildParishChurch(streets),
    buildMultose(streets),
    buildCourthouse(streets),
    hopper.group,
    harbourOffice.group,
    touristOffice.group,
    greyhound.group,
    milkMarket.group,
    chairmansLane.group,
    scilly.group,
    spaniard.group,
    tennisClub,
    whiteHouseYard.group,
    temperance.group,
    commercialHall.group,
    perryville.group,
    blueHaven.group,
    buildDesmondCastle(streets),
    buildMethodist(streets),
    buildMunicipalHall(streets),
    buildBowlingGreen(streets),
    buildConvent(streets),
    buildLongQuayHouse(streets),
    buildRobinRise(streets),
    buildPonds(map),
    harbour.group,
    parking,
    buildSports(map, field),
    buildSchoolRoofs(buildings.index),
    buildSchoolGrounds(map, buildings.index),
    buildGaaGrounds(map),
  );
  // Drawn, but not drawn again in the water: see UNREFLECTED.
  for (const thing of [roads, kerbs, streets.group, greenery.group, parking]) {
    thing.traverse(o => o.layers.set(UNREFLECTED));
  }
  camera.layers.enable(UNREFLECTED);
  const heights = heightTexture(map.ground);
  const water = buildWater(map.ground, heights, shore.edge, WATER.reflection);
  const grass = buildGrass(
    map,
    quality.grass,
    heights,
    terrain.colour,
    terrain.made,
    streets.mask,
    shore.edge,
  );
  grass.mesh.layers.set(UNREFLECTED);
  scene.add(grass.mesh);
  scene.add(water.mesh);

  const stick = new Joystick(app, {
    shows: "always",
    side: "left",
    onlyInside: true,
  });
  fly = new FlyCamera(
    camera,
    stick,
    (x, z) => courtFloor(x, z, heightAt(map.ground, x, z)),
    solids,
    renderer.domElement,
  );
  // The first look: from over the harbour, back at the town on its hill.
  fly.lookFrom(620, 150, 560, -150, 10, -40);

  const picture = new Picture(renderer, quality);
  const flyer = fly;
  const fit = (share: number): void => {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    picture.resize(Math.round(size.x * share), Math.round(size.y * share));
  };
  const sharpness = new Sharpness(fit);

  const resize = (): void => {
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, quality.pixelRatio),
    );
    renderer.setSize(window.innerWidth, window.innerHeight);
    fit(sharpness.share);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener("resize", resize);
  resize();

  let last = performance.now();
  const frame = (now: number): void => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    flyer.update(dt);
    air.time.value += dt;
    air.drift.value.x -= CLOUDS.wind[0] * dt;
    air.drift.value.y -= CLOUDS.wind[1] * dt;
    const above = Math.max(
      0,
      camera.position.y -
        Math.max(0, heightAt(map.ground, camera.position.x, camera.position.z)),
    );
    camera.near = VIEW.near + above * VIEW.nearPerMetre;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sun.update(camera, above);
    sky.position.copy(camera.position);
    water.mesh.position.set(camera.position.x, 0, camera.position.z);
    for (const [group, reach] of [
      [buildings.fine, TRIM.seenFrom],
      [buildings.edges, TRIM.edgesFrom],
      [kerbs, TRIM.kerbsFrom],
    ] as const) {
      for (const tile of group.children) {
        const {boundingSphere} = (tile as THREE.Mesh).geometry;
        tile.visible =
          boundingSphere !== null &&
          boundingSphere.distanceToPoint(camera.position) < reach;
      }
    }
    terrain.update(camera.position);
    greenery.update(camera.position);
    grass.update(camera.position, above);
    renderer.info.reset();
    water.reflect(renderer, scene, camera);
    picture.draw(scene, camera);
    sharpness.frame(now);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  hud.ready();

  if (import.meta.env.DEV) {
    // The whole toolkit for poking at it from the console.
    Object.assign(window, {
      kinsale: {
        scene,
        camera,
        fly,
        map,
        renderer,
        buildings,
        audit: () => audit(map, buildings, streets, greenery),
        greenery,
        harbour,
        streets,
        sun,
        air,
        picture,
        sharpness,
        water,
        terrain,
      },
    });
  }
}

void start();
