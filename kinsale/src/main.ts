import {audit} from "./audit";
import * as THREE from "three";
import {arrive} from "./arrival/arrival";
import townUrl from "./assets/kinsale-town.bin";
import {Joystick} from "../../shared/touchControls";
import {
  ARRIVAL,
  CLOUDS,
  FIRST_LOOK,
  PERSON,
  QUALITY,
  Quality,
  TRIM,
  UNREFLECTED,
  VIEW,
  WATER,
} from "./config";
import {isTablet, levelToTry, tooMuch, trying} from "./core/careful";
import {FlyCamera} from "./core/flyCamera";
import {air, paintCover, quake} from "./render/air";
import {buildFor, forgetSpares, sendNumbers} from "./render/builder";
import {townMaterial} from "./render/lit";
import {keepLook, keptLook} from "./person/look";
import {Rush} from "./person/rush";
import {Figure} from "./person/figure";
import {Person} from "./person/person";
import {Picture} from "./render/picture";
import {Sharpness} from "./render/sharpness";
import {Sun} from "./render/sun";
import {surfaces} from "./render/surfaces";
import {buildDressing} from "./ui/dressing";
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
import {bareAt, heightAt} from "./world/mapData";
import {buildParking} from "./world/parking";
import {standShore, thinEdge} from "./world/shore";
import {potsWith} from "./world/trimmings";
import {buildRoads} from "./world/roads";
import {buildScilly} from "./world/scilly";
import {buildCreekHead} from "./world/creekHead";
import {buildDockBar} from "./world/dockBar";
import {buildDockBeach} from "./world/dockBeach";
import {buildHavenHill} from "./world/havenHill";
import {buildManFriday} from "./world/manFriday";
import {buildRingrone} from "./world/ringrone";
import {buildSpaniard} from "./world/spaniard";
import {buildWhiteHouseYard} from "./world/whiteHouseYard";
import {buildTennisClub} from "./world/tennisClub";
import {buildScillyWalk} from "./world/scillyWalk";
import {buildMultose} from "./world/multose";
import {buildParishChurch} from "./world/parishChurch";
import {buildPonds} from "./world/ponds";
import {buildRobinRise} from "./world/robinRise";
import {buildSchoolGrounds} from "./world/schoolGrounds";
import {buildSchoolRoofs, buildSports, onTrack} from "./world/school";
import {buildSigns, letterAt} from "./world/signs";
import {decks} from "./world/decks";
import {solids} from "./world/solids";
import {buildSteps} from "./world/steps";
import {buildStreet} from "./world/street";
import {buildSky, skyLight} from "./world/sky";
import {buildStreets} from "./world/streets";
import {buildTerrain} from "./world/terrain";
import {fetchTown, readTown} from "./world/town";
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

  // What the device can be asked for.
  const tablet = isTablet();
  const level = tablet ? levelToTry() : 0;
  const quality: Quality = tablet
    ? [QUALITY.tablet, QUALITY.light, QUALITY.least][level]
    : QUALITY.high;
  const standing = tablet ? trying(level) : () => {};

  const arrival = arrive(app, tablet);
  const DONE = ARRIVAL.done;
  const packed = await fetchTown(townUrl, bytes =>
    arrival.headFor(DONE.fetched * Math.min(1, bytes / ARRIVAL.bytes)),
  );

  await arrival.open();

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
  let steady = false;
  renderer.domElement.addEventListener("webglcontextlost", () => {
    // Taken back while the town was still going up: it was too much. Once
    // more, with less, if there is any less.
    if (tablet && !steady && tooMuch(level)) {
      location.reload();
    }
  });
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
  buildHud(
    app,
    place => fly?.lookFrom(...place.from, ...place.at),
    lift => {
      if (fly) {
        fly.lift = lift;
      }
    },
  );

  await arrival.step(DONE.read);
  // All of the town in memory at once is more than a phone allows a page, so
  // each part goes to the graphics card as soon as it is made.
  buildFor(renderer);
  letterAt(quality.lettering);
  potsWith(quality.pots);
  const {map, land, hedges} = readTown(packed);
  const {roads: roadHeights, field} = land;
  const shore = standShore(map.ground, land.pieces);
  thinEdge(shore.edge, quality.edge);
  await arrival.step(DONE.painted);
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const stacks = surfaces(renderer, quality.surface);
  townMaterial(stacks);
  paintCover(renderer);
  const sun = new Sun(scene, quality.shadow);
  const sky = buildSky(camera);
  scene.add(sky);
  scene.environment = skyLight(renderer, sky);

  await arrival.step(DONE.streets);
  const streets = buildStreets(map, roadHeights, stacks, quality.road);
  digCourt(map.ground, streets.mask);
  sendNumbers(streets.mask);
  sendNumbers(shore.edge);
  await arrival.step(DONE.ground);
  const terrain = buildTerrain(
    map,
    stacks,
    streets.mask,
    shore,
    anisotropy,
    quality,
  );
  const kerbs = streets.kerbs.tiles(townMaterial());
  await arrival.step(DONE.buildings);
  const buildings = buildBuildings(map, streets, quality);
  await arrival.step(DONE.trees);
  const roads = buildRoads(map, roadHeights, streets);
  const greenery = buildGreenery(
    map,
    streets,
    shore,
    hedges,
    renderer,
    quality.hedge,
  );
  await arrival.step(DONE.places);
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
  const manFriday = buildManFriday(streets);
  const creekHead = buildCreekHead(streets);
  const dockBar = buildDockBar(streets);
  const dockBeach = buildDockBeach(streets);
  const havenHill = buildHavenHill(streets);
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
    ...manFriday.signs,
    ...dockBar.signs,
    ...whiteHouseYard.signs,
    ...temperance.signs,
    ...commercialHall.signs,
    ...perryville.signs,
    ...blueHaven.signs,
  ];
  await arrival.step(DONE.landmarks);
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
    manFriday.group,
    creekHead,
    dockBar.group,
    dockBeach,
    havenHill,
    buildRingrone(streets),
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
  forgetSpares();
  await arrival.step(DONE.water);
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
    {
      ground: (x, z) => {
        const y = courtFloor(x, z, streets.top(x, z));
        // The ground's heights carry on past the edge of a quay, and there
        // is nothing there to stand on.
        return shore.inland(x, z) < 0 ? Math.min(y, PERSON.floats) : y;
      },
      deck: (x, z, most) => decks.top(x, z, most),
      underfoot: (x, z, floor) =>
        // On a pier or a roof, or a street, or anywhere that is not a green one.
        floor > heightAt(map.ground, x, z) + 0.6 ||
        (streets.at(x, z)?.d ?? 1) < (streets.at(x, z)?.pave ?? 0) ||
        bareAt(map, x, z)
          ? "dust"
          : "grass",
      track: onTrack,
    },
    renderer.domElement,
  );
  // The first look: from over the harbour, back at the town on its hill.
  const {from: firstFrom, at: firstAt} = FIRST_LOOK;
  fly.lookFrom(...firstFrom, ...firstAt);

  const person = new Person(keptLook());
  scene.add(person.group);
  const figure = new Figure(person);
  const rush = new Rush();
  scene.add(rush.group);

  const picture = new Picture(renderer, quality);
  const flyer = fly;
  flyer.onBang = (bang, leaving) => rush.burst(bang, leaving);
  buildDressing(app, keptLook(), {
    open: on => {
      flyer.dress(on);
      stick.enabled = !on;
      stick.setVisible(!on);
    },
    wear: look => {
      person.wear(look);
      keepLook(look);
    },
  });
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

  const draw = (dt: number): void => {
    flyer.update(dt);
    person.update(flyer.doing, dt);
    person.group.visible = !flyer.tooClose;
    rush.update(
      flyer.position,
      flyer.doing.size,
      -flyer.doing.velocity.y,
      Math.max(flyer.doing.dive, flyer.doing.launch),
      dt,
    );
    const {tremor} = flyer.doing;
    rush.stir(tremor, dt);
    quake.at.value.set(...tremor.at.toArray(), tremor.power);
    quake.lean.value.copy(tremor.lean);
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
    figure.draw(renderer, flyer.doing.size);
    water.reflect(renderer, scene, camera);
    picture.draw(scene, camera);
  };

  // The first picture is the slow one, as everything has to reach the graphics
  // card for it. So it is drawn behind the cloud: one from where the swoop
  // ends, and one from where it starts, which sees other parts of the town.
  // Asking for a dot of it back waits until the card is really done, or the
  // way through the cloud would stick while it caught up.
  await arrival.step(DONE.drawn);
  draw(0);
  if (!arrival.still) {
    flyer.comeIn(new THREE.Vector3(...firstAt), ARRIVAL.swoop);
  }
  draw(0);
  const gl = renderer.getContext();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  await arrival.land();

  let last = performance.now();
  const frame = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
    last = now;
    draw(dt);
    sharpness.frame(now);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  requestAnimationFrame(() => requestAnimationFrame(() => arrival.leave()));
  // Not at once: the last of it is only drawn as the camera comes in.
  setTimeout(() => {
    steady = true;
    standing();
  }, ARRIVAL.settled * 1000);

  if (import.meta.env.DEV) {
    // The whole toolkit for poking at it from the console.
    Object.assign(window, {
      kinsale: {
        scene,
        camera,
        fly,
        person,
        draw,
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
