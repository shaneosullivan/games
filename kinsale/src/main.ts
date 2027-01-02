import {RoadGraph} from "./core/roadGraph";
import {audit} from "./audit";
import * as THREE from "three";
import {type Arrival, arrive, straightIn} from "./arrival/arrival";
import townUrl from "./assets/kinsale-town.bin";
import {SoundButton} from "../../shared/soundButton";
import {Joystick} from "../../shared/touchControls";
import {t} from "./core/words";
import {keepFitted} from "./core/fitted";
import {canReach, goIndoors, roomAsked, type RoomName} from "./core/trip";
import {goInto} from "./indoors";
import {buildRenderer} from "./render/renderer";
import {sendForHorses} from "./horses/breeds";
import {Cat, sendForCats} from "./horses/cat";
import {Dogs} from "./horses/dogs";
import {Roger} from "./horses/roger";
import {Meeting, Sport} from "./meeting/meeting";
import {Herd} from "./horses/herd";
import {
  CANNON,
  DISTANT,
  BAKERY,
  ROGER,
  DAYLIGHT,
  ARRIVAL,
  BARRIER,
  BALLOON,
  BESIDE,
  BIKES,
  BISCUIT,
  CLOUDS,
  DOGS,
  FIRST_LOOK,
  FLY,
  GULLS,
  JAEGER,
  KART,
  OUTFIT,
  PEEPHOLE,
  PERSON,
  PREVIEW,
  QUALITY,
  Quality,
  RACING,
  RALLY,
  SAILING,
  REFLECTED,
  SPECK,
  STABLES,
  TOGETHER,
  TOURS,
  TRIM,
  UNREFLECTED,
  WATER,
  SALON,
  SAMS,
  UNSEEN,
  VIEW,
  EASE,
  SHADOW,
  FAIR,
  SHEEP,
} from "./config";
import {noBubble} from "./core/noBubble";
import {Address} from "./core/address";
import {breathe} from "./core/breathe";
import {holdBack, inTurn, nearOnesHere} from "./core/inTurn";
import {
  levelToTry,
  onceMore,
  remembered,
  tooMuch,
  tooSlow,
  trying,
} from "./core/careful";
import {
  type Device,
  LEVELS,
  askedFor,
  dotsToPoint,
  firstLevel,
  lookAtDevice,
} from "./core/device";
import {keepDetail, pickedDetail} from "./core/detail";
import {Gauge} from "./core/gauge";
import {Hung} from "./render/hung";
import {buildDebug} from "./ui/debug";
import {boxReport, happened, keepBox, openBox} from "./core/blackBox";
import {paintPage} from "./render/page";
import {buildEdges} from "./ui/edges";
import {ScreenLog} from "./core/screenLog";
import {FlyCamera} from "./core/flyCamera";
import {ForceField} from "./world/forceField";
import {Sound, type From} from "./core/sound";
import {air, paintCover, quake} from "./render/air";
import {Peephole} from "./render/peephole";
import {
  buildFor,
  forgetSpares,
  leaveOut,
  sendNumbers,
  thinOut,
} from "./render/builder";
import {townMaterial} from "./render/lit";
import {keepGravity, keptGravity} from "./core/gravity";
import {allLeftOut, keepNear, roadsNear, withHousesNear} from "./core/nearby";
import {
  type Whereabouts,
  linkTo,
  spotIn,
  nearIn,
  placeAt,
  placeIn,
  latOf,
  lonOf,
} from "./core/placeLink";
import {tourIn} from "./core/tours";
import {BarRound} from "./together/barRound";
import {type Friend, Friends, besideOf, placeOf} from "./together/friends";
import {Party, invitedTo} from "./together/party";
import {type Asked, Plays} from "./together/plays";
import {SharedRace, machineOf} from "./together/sharedRace";
import {stateOf} from "./together/state";
import {buildAsking} from "./ui/asking";
import {buildKnocking} from "./ui/knocking";
import {buildTogether} from "./ui/together";
import {
  keepSpeeds,
  keepSpeedsShown,
  keptSpeeds,
  keptSpeedsShown,
} from "./core/speeds";
import {type Look, Kit, keepLook, keptLook, seenOrNot} from "./person/look";
import {Pub, sleevesOf} from "./pub/visit";
import {Salon} from "./salon/visit";
import {Bakery} from "./bakery/visit";
import {Rush} from "./person/rush";
import {Figure} from "./person/figure";
import {peopleAt} from "./person/shapes";
import {Person} from "./person/person";
import {Burst} from "./play/burst";
import {Drops} from "./play/drops";
import {Gulls} from "./play/gulls";
import {Race} from "./play/race";
import {type Contest, KartRace, rideOf} from "./racing/kartRace";
import {Skid} from "./play/skid";
import type {Loose} from "./play/skid";
import {Beacon} from "./play/beacon";
import {Spray} from "./play/spray";
import {buildDistant, copyDownTo, onlyNear} from "./render/distant";
import {Ease} from "./render/ease";
import {Picture} from "./render/picture";
import {relightPlain, shinePlain} from "./render/plain";
import {picturesAt, tickUpClose} from "./render/upClose";
import {Sharpness} from "./render/sharpness";
import {Sun, castAgain, tooLow} from "./render/sun";
import {daylight} from "./render/daylight";
import {type Bearing, type Moment, sunAt} from "./render/solar";
import {keepMoment, keptMoment} from "./core/clock";
import {Blinds, Unseen} from "./render/unseen";
import {surfaces} from "./render/surfaces";
import {buildDressing} from "./ui/dressing";
import {buildPlaque} from "./ui/plaque";
import {buildThanks} from "./ui/thanks";
import {Tours} from "./ui/tours";
import {Experience, HUD, buildHud} from "./ui/hud";
import {Previews} from "./ui/previews";
import {MiniMap} from "./ui/miniMap";
import {Readout, keepDev, keptDev} from "./ui/readout";
import {buildCarSounds} from "./ui/carSounds";
import {buildDriving} from "./ui/driving";
import {buildKarting} from "./ui/karting";
import {buildNoteCards} from "./ui/noteCards";
import {CoDriver} from "./core/coDriver";
import {Navigator} from "./racing/navigator";
import {buildRace} from "./ui/race";
import {inRing} from "./world/buildings";
import {Balloons} from "./balloon/field";
import {Fleet} from "./sailing/fleet";
import {Garage} from "./kart/garage";
import {type Kart, sendForKarts} from "./kart/kart";
import {dim, shine} from "./kart/lamps";
import {NameTag} from "./ui/nameTag";
import {buildRiding} from "./ui/riding";
import {CarControls} from "./ui/carControls";
import {buildPedalling} from "./ui/pedalling";
import {buildSpeed} from "./ui/speed";
import {buildMeeting} from "./ui/meeting";
import {buildOutfits} from "./ui/outfits";
import {Portraits} from "./ui/portraits";
import {drawAfresh} from "./ui/afresh";
import {sayTrouble} from "./ui/trouble";
import {buildBuildings} from "./world/buildings";
import {buildEasternRoad} from "./world/easternRoad";
import {buildLayBy, clearLayBy} from "./world/layBy";
import {buildCorkStreet} from "./world/corkStreet";
import {buildPearseStreet} from "./world/pearseStreet";
import {buildModernHouses} from "./world/modernHouses";
import {buildSteelUnits} from "./world/steelUnits";
import {buildCommercialPark} from "./world/commercialPark";
import {buildHolidayVillage} from "./world/holidayVillage";
import {buildMultoseSchool} from "./world/multoseSchool";
import {buildOldStation} from "./world/oldStation";
import {buildWatersland} from "./world/watersland";
import {buildFillingStation} from "./world/fillingStation";
import {buildNewRoad} from "./world/newRoad";
import {buildFarmLane} from "./world/farmLane";
import {buildSummercove} from "./world/summercove";
import {buildRemembrance} from "./world/remembrance";
import {buildRingcurran} from "./world/ringcurran";
import {buildFarmGate} from "./world/farmGate";
import {buildFriaryChurch} from "./world/friaryChurch";
import {buildFriaryCourt, courtFloor, digCourt} from "./world/friaryCourt";
import {buildFrontGardens} from "./world/frontGardens";
import {buildBackGardens, gardenAt} from "./world/backGardens";
import {buildBlacks} from "./world/blacks";
import {MarshBirds, buildMarsh} from "./world/marsh";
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
import {buildMaddenPark} from "./world/maddenPark";
import {buildGlenHouse} from "./world/glenHouse";
import {buildGrass} from "./world/grass";
import {buildGreenery} from "./world/greenery";
import {buildHarbourOffice} from "./world/harbourOffice";
import {GrainFall} from "./world/grainFall";
import {buildHopper} from "./world/hopper";
import {buildTouristOffice} from "./world/touristOffice";
import {buildHarbour} from "./world/harbour";
import {buildLandmarks} from "./world/landmarks";
import {Grid, heightAt, sandAt} from "./world/mapData";
import {buildParking} from "./world/parking";
import {offShore, standShore, thinEdge} from "./world/shore";
import {potsWith} from "./world/trimmings";
import {buildRoads} from "./world/roads";
import {buildScilly} from "./world/scilly";
import {buildCreekHead} from "./world/creekHead";
import {buildDockBar} from "./world/dockBar";
import {type Doorway, buildGroomingSalon} from "./world/groomingSalon";
import {buildSamsBar} from "./world/samsBar";
import {buildHamlets} from "./world/hamlets";
import {buildDockBeach} from "./world/dockBeach";
import {buildHavenHill} from "./world/havenHill";
import {buildEmmetPlace} from "./world/emmetPlace";
import {buildManFriday} from "./world/manFriday";
import {buildRingrone} from "./world/ringrone";
import {buildRuined} from "./world/ruined";
import {buildStables} from "./world/stables";
import type {Pusher} from "./world/stables";
import {buildSpaniard} from "./world/spaniard";
import {buildWhiteHouseYard} from "./world/whiteHouseYard";
import {buildTennisClub} from "./world/tennisClub";
import {buildScillyWalk} from "./world/scillyWalk";
import {buildMultose} from "./world/multose";
import {buildSaintEltins} from "./world/saintEltins";
import {buildParishChurch} from "./world/parishChurch";
import {buildPonds} from "./world/ponds";
import {buildBallinacubby} from "./world/ballinacubby";
import {buildRathbeg} from "./world/rathbeg";
import {buildSandycove} from "./world/sandycove";
import {Fair} from "./fair/fair";
import {Shepherd} from "./sheep/sheep";
import {GardenSwing} from "./world/gardenSwing";
import {buildEstateSign} from "./world/estateSign";
import {Decorations} from "./world/celebrations";
import {buildGnomes} from "./world/gnomes";
import {buildRobinRise} from "./world/robinRise";
import {buildSchoolGrounds} from "./world/schoolGrounds";
import {buildSchoolRoofs, buildSports, onTrack} from "./world/school";
import {buildSigns, letterAt} from "./world/signs";
import {decks} from "./world/decks";
import {buildDugganBridge, clearDuggan} from "./world/dugganBridge";
import {slides} from "./world/slides";
import {solids} from "./world/solids";
import {buildSteps} from "./world/steps";
import {buildStonySteps} from "./world/stonySteps";
import {InTheWay, banks, jumpable, lowWalls} from "./world/lowWalls";
import {stems} from "./world/stems";
import {leafGap} from "./world/trees";
import {buildStreet} from "./world/street";
import {buildSky, skyLight} from "./world/sky";
import {buildStreets} from "./world/streets";
import {plaques} from "./world/plaques";
import {seats} from "./world/seats";
import {buildTerrain} from "./world/terrain";
import {fetchTown, readTown} from "./world/town";
import {buildPierRoad} from "./world/pierRoad";
import {buildTownPark} from "./world/townPark";
import {buildWater, heightTexture} from "./world/water";

// Kinsale: the town, its harbour and the two forts, built from the map.
//
// What is where comes from OpenStreetMap, and how high it is from surveys made
// from space and from the air, boiled down by tools/build-map.mjs into one
// file. Everything here and in world/ turns that into something to look at.

/** Only part of the town, while working on it: see core/nearby.ts. */
const near = import.meta.env.DEV ? nearIn(location.hash) : null;

async function start(): Promise<void> {
  const app = document.getElementById("app");
  if (!app) {
    throw new Error("missing #app element");
  }
  // Holding a finger down is how the stick is used, and on Android that is
  // also how a menu is asked for, over the top of the controls.
  document.addEventListener("contextmenu", e => e.preventDefault());
  noBubble();
  const room = roomAsked();
  if (room) {
    goInto(room, app);
    return;
  }

  openBox();
  // From the very start, as which way up it was opened may be what matters.
  const screenLog = new ScreenLog(app);
  // What the device can be asked for.
  const device = lookAtDevice();
  if (!device) {
    sayTrouble("cannot");
    return;
  }
  const tried = levelToTry(firstLevel(device));
  if (tried.fell) {
    keepDetail(null);
  }
  const picked = pickedDetail();
  const asked = askedFor() ?? picked;
  const level = asked ?? tried.level;
  const quality: Quality = QUALITY[LEVELS[level]];

  if (import.meta.env.DEV) {
    keepNear(near);
  }
  const arrival =
    import.meta.env.DEV && near
      ? straightIn()
      : arrive(app, device.touch || level > 0, tried.fell);
  const DONE = ARRIVAL.done;
  let packed: ArrayBuffer;
  try {
    packed = await fetchTown(townUrl, bytes =>
      arrival.headFor(DONE.fetched * Math.min(1, bytes / ARRIVAL.bytes)),
    );
  } catch (e) {
    console.error(e);
    sayTrouble("download");
    return;
  }

  await arrival.open();
  // From here on it may be more than the device can hold. If it was asked for
  // by name, though, that says nothing about what it should be given.
  // One picked in the settings is tried every time, and so has to be noted.
  const noted = askedFor() === null;
  const standing = noted ? trying(level) : () => {};
  /** It is more than the device can hold: again with less, if there is any
   *  less, or say so. */
  let given = false;
  const giveWay = (): void => {
    happened("gives way");
    given = true;
    if (onceMore()) {
      happened("once more");
      location.reload();
      return;
    }
    if (picked !== null) {
      keepDetail(null);
    }
    if (noted && tooMuch(level)) {
      location.reload();
    } else {
      sayTrouble("stopped");
    }
  };
  try {
    // Whether there is no room for the town and for a room as well.
    const tight = (device.touch || level > 0) && !near;
    await build(
      screenLog,
      app,
      arrival,
      packed,
      device,
      quality,
      level,
      tight,
      standing,
      giveWay,
    );
  } catch (e) {
    if (given) {
      // Already seen to: this is only what was going on at the time.
      return;
    }
    console.error(e);
    standing();
    // Running out is one thing. Anything else is a mistake of ours, and no
    // reason to give this device less for ever after.
    if (e instanceof RangeError && /alloc|memory|length/i.test(e.message)) {
      giveWay();
    } else {
      sayTrouble("other");
    }
  }
}

/** What nobody can see through: the hills, and the houses. */
function blindsOf(g: Grid): Blinds {
  const blinds = new Blinds(
    g.x0,
    g.z0,
    (g.width - 1) * g.cell,
    (g.height - 1) * g.cell,
    (x0, z0, x1, z1) => {
      const post = (at: number, from: number, most: number): number =>
        Math.min(most - 1, Math.max(0, Math.round((at - from) / g.cell)));
      const by = UNSEEN.round;
      let low = Infinity;
      for (
        let j = post(z0 - by, g.z0, g.height);
        j <= post(z1 + by, g.z0, g.height);
        j++
      ) {
        for (
          let i = post(x0 - by, g.x0, g.width);
          i <= post(x1 + by, g.x0, g.width);
          i++
        ) {
          low = Math.min(low, g.h[j * g.width + i]);
        }
      }
      return low - UNSEEN.sunk;
    },
  );
  solids.eachRoof((...roof) => blinds.roof(...roof));
  return blinds;
}

async function build(
  screenLog: ScreenLog,
  app: HTMLElement,
  arrival: Arrival,
  packed: ArrayBuffer,
  device: Device,
  quality: Quality,
  level: number,
  tight: boolean,
  standing: () => void,
  giveWay: () => void,
): Promise<void> {
  const DONE = ARRIVAL.done;
  // Straight to where a link says, if there is one: see core/placeLink.ts.
  const sentTo =
    import.meta.env.DEV && near
      ? placeAt(near.x, near.z)
      : placeIn(location.hash);
  const letCome = holdBack(sentTo);
  sendForKarts();
  sendForHorses();
  sendForCats();
  const renderer = buildRenderer(app);
  const gauge = new Gauge(renderer);
  // A tablet may take the graphics card back while the game is put away. The
  // town is not kept in memory once it is on the card (see `onCard` in
  // render/builder.ts), so there is nothing to put back: build it again.
  // Not if it goes at once, though, or a device that cannot hold the town
  // would load it over and over.
  const began = performance.now();
  let steady = false;
  /** Off indoors, and the town is no more: see core/trip.ts. */
  let away = false;
  /** The card has been taken back, or has stopped, and everything that was on
   *  it is gone. Even if it is given back there is nothing left to draw. */
  let lost = false;
  // Safari keeps a page for a while after somebody has left it or loaded it
  // again, with all that it had on the card. That was two towns at once, and
  // the card was sometimes taken back from the new one. So it is handed back on
  // the way out; and a page that is come back to has to be built again.
  let left = false;
  window.addEventListener("pagehide", () => {
    left = true;
    renderer.getContext().getExtension("WEBGL_lose_context")?.loseContext();
  });
  window.addEventListener("pageshow", e => {
    if (e.persisted) {
      location.reload();
    }
  });
  renderer.domElement.addEventListener("webglcontextlost", () => {
    if (away || left) {
      return;
    }
    happened("graphics card taken back");
    lost = true;
    if (!steady || !document.hidden) {
      // Taken back while the town was still going up, or while it was being
      // looked at: which is for having asked too much of it.
      giveWay();
      return;
    }
    // Otherwise it mostly comes back by itself.
    setTimeout(() => {
      if (renderer.getContext().isContextLost()) {
        sayTrouble("stopped");
      }
    }, 4000);
  });
  renderer.domElement.addEventListener("webglcontextrestored", () => {
    if (left) {
      return;
    }
    if (performance.now() - began > 60000) {
      location.reload();
    } else if (steady) {
      sayTrouble("stopped");
    }
  });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(VIEW.fov, 1, VIEW.near, VIEW.far);

  let fly: FlyCamera | null = null;
  /** Off to the go-kart or a horse. There is neither yet. */
  let goTry: (what: Experience) => void = () => {};
  let goAnywhere: () => void = () => {};
  let makeTour: () => void = () => {};
  const hud = buildHud(
    app,
    place => fly?.visit(place.from, place.at, place.stand),
    what => goTry(what),
    () => goAnywhere(),
    () => makeTour(),
    () => (fly ? linkTo(fly.whereabouts) : location.href),
    lift => {
      if (fly) {
        fly.lift = lift;
      }
    },
    pulled => {
      if (fly) {
        fly.handbrake = pulled;
      }
    },
  );

  await arrival.step(DONE.read);
  // All of the town in memory at once is more than a phone allows a page, so
  // each part goes to the graphics card as soon as it is made.
  buildFor(renderer);
  letterAt(quality.lettering);
  potsWith(quality.pots);
  leaveOut(quality.specks);
  copyDownTo(quality.far.least);
  picturesAt(quality.made);
  peopleAt(quality.people);
  const {map, land, hedges, cuts, drops: falls} = await readTown(packed);
  const {roads: roadHeights, field} = land;
  const shore = await standShore(map.ground, land.pieces);
  lowWalls.ground = (x, z) => heightAt(map.ground, x, z);
  thinEdge(shore.edge, quality.edge);
  await arrival.step(DONE.painted);
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const stacks = surfaces(renderer, quality.surface);
  townMaterial(stacks);
  const cloudOver = paintCover(renderer);
  const sun = new Sun(scene, quality.shadow, quality.slack, quality.far.shade);
  const sky = buildSky(camera);
  scene.add(sky);
  let moment = keptMoment();
  let shade: THREE.WebGLRenderTarget | null = null;
  /** The light from the sky, now that it is another colour. */
  const relight = (): void => {
    const old = shade;
    shade = skyLight(renderer, sky);
    scene.environment = shade.texture;
    scene.environmentIntensity = THREE.MathUtils.lerp(
      1,
      DAYLIGHT.shade,
      air.stars.value,
    );
    relightPlain(scene.environmentIntensity);
    old?.dispose();
  };
  sun.shineFrom(daylight(sunAt(moment)));
  relight();

  await arrival.step(DONE.streets);
  const streets = await buildStreets(
    import.meta.env.DEV && near
      ? {...map, roads: roadsNear(map.roads, near)}
      : map,
    roadHeights,
    stacks,
    quality.road,
  );
  digCourt(map.ground, streets.mask);
  digCourt(map.ground, streets.mown);
  clearDuggan(map, streets);
  clearLayBy(map.ground, streets.mask);
  clearLayBy(map.ground, streets.mown);
  sendNumbers(streets.mask);
  sendNumbers(streets.mown);
  sendNumbers(shore.edge);
  await arrival.step(DONE.ground);
  const terrain = await buildTerrain(
    map,
    stacks,
    streets.mask,
    shore,
    anisotropy,
    quality,
  );
  const kerbs = streets.kerbs.tiles(townMaterial());
  await arrival.step(DONE.buildings);
  const buildings =
    import.meta.env.DEV && near
      ? await withHousesNear(map, near, () =>
          buildBuildings(map, streets, quality),
        )
      : await buildBuildings(map, streets, quality);
  await arrival.step(DONE.trees);
  const roads = await buildRoads(map, roadHeights, streets);
  await breathe();
  const duggan = buildDugganBridge(map, streets);
  const greenery = await buildGreenery(
    map,
    streets,
    shore,
    hedges,
    falls,
    renderer,
    quality.hedge,
    quality,
  );
  await arrival.step(DONE.places);
  const harbour = buildHarbour(map, quality.far);
  await breathe();
  const parking = buildParking(map, streets);
  await breathe();
  const hopper = buildHopper(streets);
  const grainFall = new GrainFall();
  hopper.group.add(grainFall.group);
  await breathe();
  const harbourOffice = buildHarbourOffice(streets);
  await breathe();
  const touristOffice = buildTouristOffice(streets);
  await breathe();
  const greyhound = buildGreyhound(streets);
  await breathe();
  const milkMarket = buildMilkMarket(streets);
  await breathe();
  const chairmansLane = buildChairmansLane(streets);
  await breathe();
  const scilly = buildScilly(streets);
  await breathe();
  const spaniard = buildSpaniard(streets);
  await breathe();
  const manFriday = buildManFriday(streets);
  await breathe();
  const emmetPlace = buildEmmetPlace(streets);
  await breathe();
  const creekHead = buildCreekHead(streets);
  await breathe();
  const estateSign = buildEstateSign(streets);
  const dockBar = buildDockBar(streets);
  const samsBar = buildSamsBar(streets);
  const jennys = buildGroomingSalon(streets);
  // The map has the whole of this one but for the going in.
  const [bx, bz] = BAKERY.door;
  const lemonLeaf: Doorway = {
    door: new THREE.Vector3(bx, streets.top(bx, bz), bz),
    out: new THREE.Vector3(BAKERY.out[0], 0, BAKERY.out[1]),
  };
  const hamlets = buildHamlets(streets);
  await breathe();
  const dockBeach = buildDockBeach(streets);
  await breathe();
  const havenHill = buildHavenHill(streets);
  await breathe();
  const tennisClub = buildTennisClub(streets);
  await breathe();
  const stables = buildStables(streets);
  const gardenSwing = new GardenSwing(streets);
  await breathe();
  const maddenPark = buildMaddenPark(streets);
  await breathe();
  const whiteHouseYard = buildWhiteHouseYard(streets);
  await breathe();
  const temperance = buildTemperance(streets);
  await breathe();
  const commercialHall = buildCommercialHall(streets);
  await breathe();
  const perryville = buildPerryville(streets);
  await breathe();
  const blueHaven = buildBlueHaven(streets);
  await breathe();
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
    ...emmetPlace.signs,
    ...dockBar.signs,
    ...samsBar.signs,
    ...jennys.signs,
    ...hamlets.signs,
    ...whiteHouseYard.signs,
    ...temperance.signs,
    ...commercialHall.signs,
    ...perryville.signs,
    ...blueHaven.signs,
    ...maddenPark.signs,
  ];
  await arrival.step(DONE.landmarks);
  const placed: Array<THREE.Object3D> = [];
  for (const part of [
    terrain.group,
    streets.group,
    kerbs,
    buildings.mesh,
    buildings.fine,
    buildings.edges,
    () => buildSigns(lettered, anisotropy),
    () => buildLandmarks(map),
    roads,
    duggan.group,
    duggan.fine,
    greenery.group,
    () => buildStreet(map, streets),
    () => buildPearseStreet(streets),
    () => buildCorkStreet(map, streets),
    () => shore.build(map),
    () => buildScillyWalk(map, streets, shore),
    () => buildSteps(map, streets),
    // Letters on a step are small, and there is only this one of them.
    () => buildStonySteps(map, streets, Math.max(0.5, quality.lettering)),
    () => buildGlenHouse(map, streets),
    () => buildFrontGardens(streets),
    () => buildFarmGate(map, streets),
    () => buildEasternRoad(map, streets),
    () => buildLayBy(map, streets),
    () => buildSteelUnits(map, streets),
    () => buildWatersland(streets),
    () => buildHolidayVillage(streets),
    () => buildOldStation(streets),
    () => buildCommercialPark(streets),
    () => buildMultoseSchool(streets),
    () => buildFillingStation(map, streets),
    () => buildNewRoad(streets),
    () => buildFarmLane(streets),
    () => buildSummercove(streets),
    () => buildRingcurran(streets),
    () => buildRemembrance(streets),
    () => buildSaintEltins(streets),
    () => buildModernHouses(map, streets),
    () => buildFriaryCourt(map, streets),
    () => buildFriaryChurch(streets),
    () => buildParishChurch(streets),
    () => buildMultose(streets),
    () => buildCourthouse(streets),
    hopper.group,
    harbourOffice.group,
    touristOffice.group,
    greyhound.group,
    milkMarket.group,
    chairmansLane.group,
    scilly.group,
    spaniard.group,
    manFriday.group,
    emmetPlace.group,
    creekHead,
    estateSign,
    dockBar.group,
    samsBar.group,
    jennys.group,
    hamlets.group,
    dockBeach,
    havenHill,
    () => buildRingrone(streets),
    () => buildRuined(streets),
    () => buildBackGardens(map, streets),
    () => buildBlacks(streets),
    () => buildMarsh(map, streets, Math.sqrt(quality.grass / 90000)),
    stables.group,
    gardenSwing.group,
    tennisClub,
    whiteHouseYard.group,
    temperance.group,
    commercialHall.group,
    perryville.group,
    blueHaven.group,
    maddenPark.group,
    () => buildDesmondCastle(streets),
    () => buildMethodist(streets),
    () => buildMunicipalHall(streets),
    () => buildBowlingGreen(streets),
    () => buildTownPark(streets, shore),
    () => buildPierRoad(streets, shore),
    () => buildConvent(streets),
    () => buildLongQuayHouse(streets),
    () => buildRobinRise(streets),
    () => buildGnomes(streets),
    () => buildRathbeg(streets),
    () => buildBallinacubby(streets),
    () => buildSandycove(streets),
    () => buildPonds(map),
    harbour.group,
    parking,
    () => buildSports(map, field),
    () => buildSchoolRoofs(buildings.index),
    () => buildSchoolGrounds(map, buildings.index),
    () => buildGaaGrounds(map),
  ]) {
    if (import.meta.env.DEV && typeof part === "function" && allLeftOut(part)) {
      continue;
    }
    const thing = typeof part === "function" ? part() : part;
    scene.add(thing);
    placed.push(thing);
    await breathe();
  }
  forgetSpares();
  lowWalls.trim();
  banks.trim();
  await arrival.step(DONE.water);
  // Drawn, but not drawn again in the water: see UNREFLECTED.
  for (const thing of [roads, kerbs, streets.group, greenery.group, parking]) {
    thing.traverse(o => o.layers.set(UNREFLECTED));
  }
  camera.layers.enable(UNREFLECTED);
  // These never move. Three would otherwise ask each of their few thousand
  // pieces where it is, for every picture of a frame.
  for (const thing of [
    terrain.group,
    buildings.mesh,
    buildings.fine,
    buildings.edges,
    streets.group,
    greenery.group,
  ]) {
    thing.updateMatrixWorld();
    thing.updateMatrixWorld = () => {};
  }
  const moorings = new THREE.Box3().setFromObject(harbour.group);
  const unseen = new Unseen(blindsOf(map.ground));
  const parts = new Set<THREE.Mesh>();
  for (const thing of [
    terrain.group,
    buildings.mesh,
    streets.group,
    roads,
    kerbs,
    ...placed,
  ]) {
    thing.updateMatrixWorld();
    thing.traverse(o => {
      if (o instanceof THREE.Mesh) {
        parts.add(o);
      }
    });
  }
  const solidParts = [...parts];
  for (const thing of [buildings.fine, buildings.edges, greenery.group]) {
    thing.traverse(o => {
      if (o instanceof THREE.Mesh) {
        parts.add(o);
      }
    });
  }
  const distant = buildDistant(quality.far);
  scene.add(distant.group);
  // Signs, for the most part: each has a picture of its own, and so is drawn by
  // itself, for a dot or two.
  for (const mesh of solidParts) {
    const {geometry, userData} = mesh;
    const own = mesh instanceof THREE.InstancedMesh ? mesh : geometry;
    if (!own.boundingSphere && geometry.attributes.position.array) {
      own.computeBoundingSphere();
    }
    // Nor the nearest trees, which are put in as somebody comes near them: there
    // are none in it yet, and nothing at all is too small to see from anywhere.
    if (
      own.boundingSphere &&
      !own.boundingSphere.isEmpty() &&
      !userData.copied
    ) {
      const about = own.boundingSphere.clone().applyMatrix4(mesh.matrixWorld);
      const each = (userData.each as number | undefined) ?? about.radius;
      const {index, attributes} = geometry;
      const heavy =
        (index ?? attributes.position).count / 3 > DISTANT.heavy.triangles;
      if (heavy) {
        onlyNear(mesh, about, each * quality.crumbs * DISTANT.heavy.share);
      } else if (each < DISTANT.oddment) {
        onlyNear(mesh, about, each * quality.crumbs);
      }
    }
  }
  const peephole = new Peephole(parts, unseen, greenery.planted);
  const watched = new THREE.Vector3();
  const heights = heightTexture(map.ground);
  const water = buildWater(
    map.ground,
    heights,
    shore.edge,
    quality.reflection,
    quality.mirrors,
  );
  const grass = buildGrass(
    map,
    quality.grass,
    quality.bent,
    heights,
    terrain.colour,
    terrain.made,
    streets.mown,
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
  const underfoot = (x: number, z: number, floor: number): "dust" | "grass" => {
    // A footpath lies right on the grass, so it has to be asked for first.
    const laid = decks.madeOf(x, z, floor);
    if (laid) {
      return laid === "grass" ? "grass" : "dust";
    }
    const street = streets.at(x, z);
    const ground = heightAt(map.ground, x, z);
    // On a roof, or a street, or anywhere that is not painted green; or down
    // in the Friary's court, where the green is of the hill dug out for it.
    return floor > ground + 0.6 ||
      courtFloor(x, z, ground) !== ground ||
      (street && street.d < street.pave) ||
      terrain.hard(x, z)
      ? "dust"
      : "grass";
  };
  /** The top of the land. */
  const landAt = (x: number, z: number): number => {
    const y = courtFloor(x, z, streets.top(x, z));
    // The ground's heights carry on past the edge of a quay, and there is
    // nothing there to stand on.
    return offShore(shore, x, z) ? Math.min(y, PERSON.floats) : y;
  };
  fly = new FlyCamera(
    camera,
    stick,
    (x, z) => courtFloor(x, z, heightAt(map.ground, x, z)),
    solids,
    {
      ground: landAt,
      deck: (x, z, most) => decks.top(x, z, most),
      underfoot,
      track: onTrack,
    },
    renderer.domElement,
  );
  fly.sharp = quality.far.from;
  // The first look: from over the harbour, back at the town on its hill.
  const {from: firstFrom, at: firstAt} = FIRST_LOOK;
  fly.lookFrom(...firstFrom, ...firstAt);

  const person = new Person(keptLook());
  scene.add(person.group);
  const rush = new Rush();
  scene.add(rush.group);
  const drops = new Drops();
  /** What there is to kick up at a spot, for somebody standing there. */
  const loose = (x: number, z: number, floor: number): Loose => {
    const onLand = floor < heightAt(map.ground, x, z) + 0.6;
    if (onLand && floor < 0.12) {
      return "water";
    }
    if (onLand && sandAt(map, x, z)) {
      return "sand";
    }
    return underfoot(x, z, floor) === "grass" ? "grass" : "stones";
  };
  /** And what it sounds like to go up from there, or come down on it, with a
   *  bang. */
  const liftsFrom = (
    x: number,
    z: number,
    floor: number,
  ): Exclude<From, "air"> => {
    const made = decks.madeOf(x, z, floor);
    if (made) {
      return made === "rock" ? "rock" : made === "grass" ? "grass" : "stones";
    }
    // Well off the ground with a building just under them.
    const roof = solids.topNear(x, z, 0.01);
    return floor > heightAt(map.ground, x, z) + 1.5 &&
      Math.abs(floor - roof) < 0.6
      ? "roof"
      : loose(x, z, floor);
  };
  const skid = new Skid(drops, loose);
  const spray = new Spray(drops, out => person.wetPart(out));
  const beacon = new Beacon();
  const miniMap = new MiniMap(hud, map);
  miniMap.onPick = (x, z) => flyer.flyOver(x, z);
  const burst = new Burst(cloudOver, drops);
  const gulls = new Gulls((x, z) => {
    const ground = heightAt(map.ground, x, z);
    const roof = solids.topNear(x, z, 0.01);
    const y = Math.max(roof, decks.top(x, z, Math.max(ground, 0) + 6));
    // Out of anybody's reach; or on a pier, which is over the water.
    return y > Math.max(ground, 0) + (roof === y ? 2.5 : 0.3) ? y : null;
  });
  const waders = new MarshBirds(map);
  scene.add(drops.mesh, spray.group, gulls.mesh, beacon.group, waders.group);
  // Nor are these drawn again in the water, which is full of them already.
  for (const thing of [drops.mesh, spray.group, beacon.group]) {
    thing.traverse(o => o.layers.set(UNREFLECTED));
  }

  const picture = new Picture(renderer, quality);
  const flyer = fly;
  flyer.roads = new RoadGraph(map.roads, cuts);
  const sound = new Sound();
  const under = (x: number, z: number, y: number): number =>
    Math.max(PERSON.floats, landAt(x, z), decks.top(x, z, y + PERSON.step));
  const probe = new THREE.Vector3();
  const found: InTheWay = {share: 0, top: 0};
  const herd = new Herd(
    {
      floor: under,
      room: (x, z, y) => {
        const floor = under(x, z, y);
        probe.set(x, floor + 1, z);
        return (
          floor > -0.3 &&
          Math.abs(floor - y) < 1 &&
          solids.free(probe, 1) &&
          !stems.near(x, z, 0.8)
        );
      },
      fenced: (ax, az, bx, bz, y) => jumpable(ax, az, bx, bz, y + 0.4, found),
      grass: (x, z, y) => underfoot(x, z, y) === "grass",
      fence: (ax, az, bx, bz, y) =>
        jumpable(ax, az, bx, bz, y + 0.4, found) ? found : null,
      way: (from, x, z) => flyer.wayTo({x: from.x, y: from.y, z: from.z}, x, z),
    },
    stables.stalls,
  );
  scene.add(herd.group);
  const cats = [BISCUIT, JAEGER].map(who => {
    const cat = new Cat(
      who,
      under,
      (from, x, z) => flyer.wayTo({x: from.x, y: from.y, z: from.z}, x, z),
      quality.fur,
    );
    cat.onMiaow = () => sound.miaow();
    scene.add(cat.mesh);
    if (cat.cushion) {
      scene.add(cat.cushion);
    }
    return {cat, name: new NameTag(app)};
  });
  const guest = {
    feet: flyer.doing.feet,
    yaw: 0,
    still: false,
    sat: false,
    lap: new THREE.Vector3(),
    car: null as Kart | null,
  };
  const dogs = new Dogs(
    {
      floor: under,
      way: (from, x, z) => flyer.wayTo({x: from.x, y: from.y, z: from.z}, x, z),
      things: () => garage.all,
      cats: cats.map(({cat}) => cat.at),
    },
    quality.fur,
  );
  dogs.onBark = size => sound.bark(size);
  scene.add(dogs.group);
  const garden = gardenAt(...ROGER.home);
  const roger = garden
    ? new Roger(
        garden,
        {
          floor: under,
          way: (from, x, z) =>
            flyer.wayTo({x: from.x, y: from.y, z: from.z}, x, z),
          things: () => [],
          cats: [],
        },
        quality.fur,
      )
    : null;
  if (roger) {
    scene.add(roger.group);
  }
  const rogerName = new NameTag(app);
  const dogNames = DOGS.all.map(({name}) => ({name, tag: new NameTag(app)}));
  herd.onNeigh = size => sound.neigh(size);
  herd.onHoof = (at, speed, loud) => {
    const hard = Math.min(1, 0.35 + speed * 0.05) * loud;
    // Going by what it comes down on, as it may still be a little way up.
    const floor = under(at.x, at.z, at.y);
    const rock = decks.madeOf(at.x, at.z, floor) === "rock";
    // Unless it is some that the sea is over.
    const wet = rock && floor < 0;
    sound.hoof(wet ? "water" : rock ? "rock" : loose(at.x, at.z, floor), hard);
  };
  const {doors} = stables;
  // The horses go in and out by themselves, however far off anybody is.
  const heard = ({x, z}: {x: number; z: number}): number => {
    const {feet} = flyer.doing;
    return 1 - Math.hypot(feet.x - x, feet.z - z) / STABLES.heard;
  };
  doors.onPush = at => sound.creak(heard(at));
  doors.onShut = (at, fast) => sound.clap(fast * 0.4 * heard(at));
  flyer.hidden = at => doors.hides(at);
  const treetop = (x: number, z: number): number =>
    stems.touching(x, z, 1.5)?.top ?? -Infinity;
  const balloons = new Balloons(
    {
      top: (x, z) =>
        Math.max(
          0,
          landAt(x, z),
          decks.top(x, z, Infinity),
          solids.topNear(x, z, 0.01),
          treetop(x, z),
        ),
      // As they are when it is asked, which is after they are known.
      get bounds() {
        return flyer.bounds;
      },
    },
    (x, z) => Math.max(0, landAt(x, z)),
    (x, y, z) => sees(x, y, z),
  );
  scene.add(balloons.group);
  flyer.cloth = (x, z) => balloons.clothTop(x, z);
  balloons.onBump = (hard, at) => {
    const far = at.distanceTo(flyer.doing.feet);
    sound.boing(hard * (1 - far / BALLOON.heard));
  };
  const fleet = new Fleet(
    harbour.boats,
    {
      // Past the edge of a quay the ground's heights carry on, under nothing.
      shallow: (x, z, deep) =>
        (heightAt(map.ground, x, z) > -deep && !offShore(shore, x, z)) ||
        decks.top(x, z, SAILING.freeboard) > -deep,
      over: (x, z) => decks.top(x, z, Infinity),
      get bounds() {
        return flyer.bounds;
      },
      sees: (x, z) => sees(x, 0, z),
    },
    drops,
  );
  scene.add(fleet.group);
  fleet.onBump = (hard, {x, z}) => {
    const {feet} = flyer.doing;
    const far = Math.hypot(x - feet.x, z - feet.z);
    if (hard > 0.4) {
      sound.bump(hard * Math.max(0, 1 - far / BALLOON.heard));
    }
  };
  const fair = new Fair((x, z) => heightAt(map.ground, x, z));
  scene.add(fair.group);
  flyer.besideRide = ride => fair.beside(ride);
  fair.onBump = (ride, hard) => {
    if (ride !== flyer.rides) {
      return;
    }
    if (ride.stands) {
      sound.boing(hard * 0.8);
    } else {
      sound.bump(hard * 1.4);
    }
  };
  const shepherd = new Shepherd((x, z) => heightAt(map.ground, x, z), drops);
  scene.add(shepherd.group);
  shepherd.onSnip = () => sound.snip();
  shepherd.onBaa = (size, at) =>
    sound.baa(size, 1 - at.distanceTo(flyer.doing.feet) / SHEEP.heard);
  /** They are on something, or have something, that they were told how to use. */
  let advised = false;
  const riding = buildRiding(
    app,
    () => {
      if (flyer.aboard) {
        flyer.dismount();
        return;
      }
      if (shepherd.job) {
        if (shepherd.job === "shears") {
          riding.hint("Walk up to a woolly sheep");
        } else {
          riding.hint(null);
        }
        shepherd.press(flyer);
        return;
      }
      if (fair.near && !flyer.riding && !flyer.driven) {
        flyer.ride(fair.near);
        riding.hint(fair.near.words.hint);
        return;
      }
      if (balloons.near && !flyer.riding && !flyer.driven) {
        flyer.float(balloons.near);
        return;
      }
      if (fleet.near) {
        plays.ask("boat", {which: fleet.all.indexOf(fleet.near)});
        fleet.take(fleet.near);
        flyer.sail(fleet.near);
        return;
      }
      if (flyer.driven) {
        garage.now.getOut();
      } else if (garage.near) {
        garage.getIn(flyer);
        setSpeeds();
      } else if (flyer.riding) {
        flyer.dismount();
      } else {
        herd.getUp(flyer);
      }
    },
    () => {
      roger?.throw(person);
      dogs.fetching?.throw(person);
    },
  );
  // The horse and the kart are each left at whatever was last picked for them.
  const speeds = keptSpeeds();
  let speedsShown = keptSpeedsShown();
  const speedPicker = buildSpeed(app, speed => {
    speeds[flyer.driven ? "kart" : "horse"] = speed;
    keepSpeeds(speeds);
    setSpeeds();
  });
  const pedalling = buildPedalling(app, hud, much => {
    garage.now.push = much;
  });
  const carControls = new CarControls(hud);
  flyer.wheel = carControls;
  let settling: ReturnType<typeof setTimeout> | undefined;
  /** Where the sun is, and on its way to where: it goes across the sky to the
   *  time that a tour has set, and does not jump. */
  let shown = sunAt(moment);
  let sweep: {from: Bearing; to: Bearing; t: number; drawn: number} | null =
    null;
  const turnTo = (when: Moment): void => {
    const to = sunAt(when);
    const now = sweep?.to ?? shown;
    if (
      Math.abs(to.azimuth - now.azimuth) < 0.01 &&
      Math.abs(to.elevation - now.elevation) < 0.01
    ) {
      return;
    }
    sweep = {from: {...shown}, to, t: 0, drawn: 0};
  };
  const turnSun = (dt: number): void => {
    if (!sweep) {
      return;
    }
    const {seconds, times} = TOURS.sweep;
    const {from, to} = sweep;
    sweep.t = Math.min(1, sweep.t + dt / seconds);
    // Every shadow in the town is drawn over for it, so not for each picture.
    if (sweep.t < 1 && (sweep.t - sweep.drawn) * seconds < 1 / times) {
      return;
    }
    sweep.drawn = sweep.t;
    const k = THREE.MathUtils.smoothstep(sweep.t, 0, 1);
    const round = ((to.azimuth - from.azimuth + 540) % 360) - 180;
    shown = {
      azimuth: from.azimuth + round * k,
      elevation: from.elevation + (to.elevation - from.elevation) * k,
    };
    sun.shineFrom(daylight(shown));
    paintPage();
    if (sweep.t >= 1) {
      sweep = null;
      relight();
    }
  };
  const tours = new Tours(
    app,
    flyer,
    at => solids.free(at, 0.5),
    under,
    () => sound.clap(0.2),
    when => turnTo({...moment, ...when}),
    () => moment,
  );
  scene.add(tours.scrolls.group);
  tours.scrolls.group.traverse(o => o.layers.set(UNREFLECTED));
  makeTour = () => tours.create();
  /** What they have on to ride in, and whether there is still time to pick
   *  something else, which is until they set off. */
  let kit: Kit = "helmet";
  /** Whether they picked that themselves. */
  let picked = false;
  let choosing = false;
  let mounted = false;
  const portraits = new Portraits(renderer);
  const outfits = buildOutfits(app, outfit => {
    // The same one again is back to their own clothes.
    kit = kit === outfit ? "helmet" : outfit;
    picked = kit !== "helmet";
    sound.clap(0.3);
  });
  /** Whether they have still to say what they want to do on it. */
  let undecided = false;
  const meeting = new Meeting(
    streets,
    flyer,
    (x, z, y) => Math.max(streets.top(x, z), decks.top(x, z, y + 0.45)),
    {
      count: n => {
        rides.count(n);
        if (n > 0) {
          sound.tick(false);
        } else {
          sound.gun();
        }
      },
      finish: result => {
        rides.finish(result);
        sound.home(
          result.sport === "racing" ? result.place === 1 : result.kept === 0,
        );
      },
      over: clear => {
        if (clear) {
          sound.clap(0.3);
        } else {
          sound.bump(3);
        }
        if (meeting.on) {
          rides.cheer(t(clear ? "Good jump!" : "Oops!"));
        }
      },
    },
  );
  scene.add(meeting.group);
  const ride = (sport: Sport, friends: SharedRace | null = null): void => {
    // Dressed for it, if they had not picked anything.
    kit = picked ? kit : sport;
    meeting.start(sport, friends);
  };
  /** The same for somebody who has only now been put on a horse: they are not to
   *  be asked what they would like to do on it. */
  const rideAlong = (friends: SharedRace): void => {
    if (!flyer.riding) {
      getOff();
      herd.getUpOnAny(flyer);
      picked = false;
      mounted = true;
    }
    choosing = undecided = false;
    ride("racing", friends);
  };
  const compete = (sport: Sport): void => {
    // They may have got down while the curtain was closing.
    if (flyer.riding) {
      // The others may like to be in it: then it starts once they have said.
      if (sport === "racing" && plays.askRace("", "horse")) {
        meeting.stop();
      } else {
        ride(sport);
      }
    }
  };
  const rides = buildMeeting(
    app,
    {
      choose: what => {
        undecided = false;
        if (what !== "ride") {
          compete(what);
        }
      },
      done: () => {
        meeting.stop();
        choosing = undecided = true;
      },
      again: compete,
    },
    RACING.home.waits,
  );
  const dressToRide = (): void => {
    person.closeUp(flyer.dressing);
    if (flyer.dressing) {
      // Their own clothes are what is being looked at. What they ride in is for
      // when they are back on.
      person.dressFor(null);
      rides.offer(false);
      outfits.show(null, person.wears.body, kit);
      return;
    }
    if (flyer.riding && !mounted) {
      kit = "helmet";
      picked = false;
      choosing = undecided = true;
    }
    mounted = flyer.riding;
    const {x, z} = flyer.doing.velocity;
    if (!mounted || flyer.airborne || Math.hypot(x, z) > OUTFIT.moving) {
      choosing = false;
    }
    if (meeting.on) {
      choosing = false;
    }
    rides.offer(choosing && undecided);
    const cycling = flyer.driven !== null && garage.now.bike !== null;
    person.dressFor(mounted ? kit : cycling ? "helmet" : null);
    outfits.show(
      choosing && !person.bare ? portraits.of(person.wears, flyer.doing) : null,
      person.wears.body,
      kit,
    );
  };
  const yard = doors.about;
  /** The doors, and whoever is leaning on them. */
  const swing = (dt: number): void => {
    const {feet, way} = flyer.doing;
    const pushers: Array<Pusher> = [];
    const far = yard.far + 4;
    if (Math.hypot(feet.x - yard.x, feet.z - yard.z) < far && way === "foot") {
      pushers.push({x: feet.x, z: feet.z, foot: feet.y, wide: 0.42});
    }
    for (const [x, z] of herd.bodies([yard.x, yard.z], far)) {
      pushers.push({x, z, foot: under(x, z, 100), wide: 0.36});
    }
    doors.update(pushers, dt);
  };
  gulls.onCry = () => sound.cry();
  const {x0, z0, width, height, cell} = map.ground;
  const barrier = new ForceField({
    x0: x0 + BARRIER.inset,
    z0: z0 + BARRIER.inset,
    x1: x0 + (width - 1) * cell - BARRIER.inset,
    z1: z0 + (height - 1) * cell - BARRIER.inset,
  });
  scene.add(barrier.mesh);
  flyer.bounds = barrier.bounds;
  const inView = new THREE.Frustum();
  const ball = new THREE.Sphere();
  /** Whether something the size of the kart there is in the picture, and not
   *  behind a house or over a hill; or is right beside them. */
  const sees = (x: number, y: number, z: number): boolean => {
    const {near, high} = KART.returns;
    const {feet} = flyer.doing;
    if (Math.hypot(x - feet.x, z - feet.z) < near) {
      return true;
    }
    const eye = camera.position;
    const far = Math.hypot(x - eye.x, z - eye.z);
    if (far > KART.seenFrom) {
      return false;
    }
    ball.center.set(x, y + high / 2, z);
    ball.radius = 1.6;
    inView.setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    );
    if (!inView.intersectsSphere(ball)) {
      return false;
    }
    // A metre at a time, stopping short of what it is parked against.
    for (let d = 1; d < far - 1.5; d++) {
      const k = d / far;
      const px = eye.x + (x - eye.x) * k;
      const pz = eye.z + (z - eye.z) * k;
      const py = eye.y + (y + high - eye.y) * k;
      if (
        heightAt(map.ground, px, pz) > py ||
        solids.topNear(px, pz, 0.01) > py
      ) {
        return false;
      }
    }
    return true;
  };
  const garage = new Garage(
    {
      // It steps up a kerb, and not on to a table.
      floor: (x, z, y) =>
        // The low stone sail on the quay is for riding up. It is solid as well,
        // but only its sides keep anybody out.
        Math.max(
          PERSON.floats,
          streets.top(x, z),
          decks.top(x, z, y + 0.45),
          slides.ramp(x, z, y + 0.45),
        ),
      kind: loose,
      wet: (x, z, floor) =>
        loose(x, z, floor) === "water" ||
        floor < 0.05 ||
        // The ground's heights carry on past the edge of a quay, with nothing
        // there: unless it is a pier.
        (offShore(shore, x, z) && decks.top(x, z, floor + 0.1) < floor - 0.2) ||
        map.ponds.some(
          ({level, ring}) => floor < level + 0.02 && inRing(ring, x, z),
        ),
      sees,
    },
    drops,
    barrier.bounds,
  );
  const {kart} = garage;
  scene.add(...garage.all.map(one => one.group));
  const figure = new Figure(
    person,
    garage.all.filter(one => one.bike),
  );
  scene.add(person.gloves.group);
  const karting = new KartRace(
    kart,
    flyer,
    map.roads,
    streets,
    (x, z, y) => Math.max(streets.top(x, z), decks.top(x, z, y + 0.45)),
    {
      count: n => {
        contests.count(n);
        if (n > 0) {
          sound.tick(false);
        } else {
          sound.gun();
          gulls.scare(flyer.position, GULLS.gun);
        }
      },
      finish: result => {
        contests.finish(result);
        sound.home(result.kept === 0 || result.place === 1);
      },
      bump: hard => sound.bump(hard),
    },
  );
  scene.add(karting.group);
  const coDriver = new CoDriver(() => sound.voices, RALLY.notes.word);
  const navigator = new Navigator(
    coDriver,
    streets,
    () => !sound.hears("voice"),
  );
  /** Whether there is still time to pick what to do in the kart, which is until
   *  they set off in it. */
  let picking = false;
  let aboard = false;
  const enter = (contest: Contest, course?: string): void => {
    // They may have got out while the curtain was closing.
    if (flyer.driven) {
      picking = false;
      karting.start(contest, garage.now, course);
      setSpeeds();
      karting.update(camera.position, 0);
    }
  };
  const leave = (): void => {
    karting.stop();
    setSpeeds();
  };
  /** A race: with the others, if there are any and they would like to. */
  const racing = (course: string): void => {
    if (!flyer.driven) {
      return;
    }
    picking = false;
    if (plays.askRace(course, garage.now.bike ? "bike" : "kart")) {
      leave();
    } else {
      enter("race", course);
    }
  };
  /** And only driving about in it, which they may like to do as well. */
  const alongInThis = (): void => {
    const {car, bike} = garage.now;
    plays.ask(car ? "rally" : bike ? "cycle" : "kart");
  };
  const contests = buildKarting(
    app,
    {
      choose: (what, course) => {
        picking = false;
        if (what === "race") {
          racing(course);
          return;
        }
        alongInThis();
        if (what !== "drive") {
          enter(what, course);
        }
      },
      exit: () => {
        leave();
        garage.now.hopOut();
      },
      done: leave,
      again: contest => {
        const course = karting.track?.plan.id;
        if (contest === "race" && course) {
          racing(course);
        } else {
          enter(contest, course);
        }
      },
      look: () => {
        flyer.cockpit = !flyer.cockpit;
      },
    },
    RACING.home.waits,
  );
  const showNotes = buildNoteCards(app);
  const offerContests = (): void => {
    if (flyer.driven && !aboard && !flyer.dressing) {
      picking = !karting.on;
    }
    aboard = flyer.driven !== null || flyer.dressing;
    const {now} = garage;
    const {x, z} = now.velocity;
    const still = Math.hypot(x, z) < OUTFIT.moving;
    if (!flyer.driven || !still) {
      if (picking && flyer.driven) {
        // Off in it with nothing picked.
        alongInThis();
      }
      picking = false;
    }
    contests.offer(picking && !flyer.dressing, rideOf(now));
    contests.cockpit(
      flyer.driven &&
        // At any time on a bicycle, which has nothing else up there.
        (now.bike || (now.car && still)) &&
        !flyer.dressing &&
        karting.stage !== "home"
        ? flyer.cockpit
        : (flyer.floats || flyer.rides) && !flyer.dressing
          ? flyer.cockpit
          : null,
      flyer.floats ? "balloon" : flyer.rides ? "fair" : rideOf(now),
      flyer.floats !== null ||
        flyer.rides !== null ||
        (now.bike !== null && !picking),
    );
    // The things to do and the places to go are laid out right over it.
    const free =
      !flyer.dressing &&
      !contests.reading &&
      !rides.reading &&
      !hud.classList.contains(HUD.open);
    if (stick.enabled !== free) {
      stick.enabled = free;
    }
    // A kart or a car has its own, but is still for the keys the stick has.
    stick.setVisible(free && !(flyer.driven && !now.bike));
  };
  const setSpeeds = (): void => {
    // With the buttons put away it is all they can do, or whoever had picked
    // slow would be left at it with nothing to say why.
    flyer.gait = speedsShown ? speeds.horse : "fast";
    // And everybody in a race has the same kart.
    // A bicycle has a bar of its own for that.
    for (const {body, spec, bike} of garage.all) {
      const picks = speedsShown && !karting.on && !bike;
      body.top = spec.speeds[picks ? speeds.kart : "fast"];
    }
  };
  setSpeeds();
  garage.all.forEach(one => (one.onBump = hard => sound.bump(hard)));
  const previews = new Previews(renderer, hud);
  /** The bicycle that is on its button. */
  const onButton = BIKES.all[PREVIEW.cycle.which];
  /** Whether they are on one of those already. */
  const onIt = (what: Experience): boolean => {
    const {car = null, bike = null} = flyer.driven ? garage.now : {};
    switch (what) {
      case "kart":
        return flyer.driven !== null && !car && !bike;
      case "rally":
        return car !== null;
      case "cycle":
        return bike !== null;
      case "horse":
        return flyer.riding;
      case "balloon":
        return flyer.floats !== null;
      case "boat":
        return flyer.sails !== null;
      case "fair":
        return flyer.rides !== null;
      default:
        return false;
    }
  };
  /** Down on their own feet, off or out of whatever they are on, and with any
   *  race they were in given up. */
  const getOff = (): void => {
    if (karting.on) {
      leave();
    }
    if (meeting.on) {
      meeting.stop();
    }
    race.stop();
    if (flyer.driven) {
      garage.now.hopOut();
    }
    flyer.dismount();
  };
  goTry = what => {
    if (onIt(what)) {
      return;
    }
    getOff();
    // In a kart there is still a choice of what to do, and at the bar they are
    // asked once they are in there.
    if (
      what !== "fair" &&
      ["horse", "balloon", "groom", "cook"].includes(what)
    ) {
      plays.ask(what);
    }
    if (what === "kart") {
      kart.waitFor(BESIDE.waits);
      flyer.flyBeside(kart, BESIDE.kart);
    } else if (what === "horse") {
      const one = herd.call(flyer.position, BESIDE.waits);
      flyer.flyBeside(one, BESIDE.horse);
    } else if (what === "rally") {
      const car = garage.all.find(k => k.car?.id === PREVIEW.rally.which)!;
      car.waitFor(BESIDE.waits);
      // The others stand beside it.
      garage.all.forEach(one => one.expect());
      flyer.flyBeside(car, BESIDE.rally);
    } else if (what === "cycle") {
      const bike = garage.all.find(k => k.bike === onButton)!;
      bike.waitFor(BESIDE.waits);
      flyer.flyBeside(bike, BESIDE.cycle);
    } else if (what === "balloon") {
      balloons.gather();
      const {at, yaw} = BALLOON.stand;
      flyer.standAt(...at, yaw);
      flyer.pitch = BALLOON.stand.pitch;
    } else if (what === "boat") {
      const {at, yaw, pitch, clears} = SAILING.stand;
      fleet.gather(...at, clears);
      flyer.standAt(...at, yaw);
      flyer.pitch = pitch;
    } else if (what === "fair") {
      const {at, pitch} = FAIR.stand;
      const {x, z} = fair.at(...at);
      // Down the middle of it, to the big wheel at the other end.
      flyer.standAt(x, z, FAIR.turned - Math.PI / 2);
      flyer.pitch = pitch;
    } else {
      const doors = {pint: samsBar, groom: jennys, cook: lemonLeaf};
      flyer.flyToDoor(doors[what]);
    }
  };
  /** Indoors, where nothing of the town is to be heard. */
  const hush = (): void => {
    sound.creak();
    riding.show(null);
    sound.skim(0);
    sound.froth(0, 0);
    sound.purr(0);
    sound.organ(0);
  };
  /** Back out in the street, facing where they have been, as when they came. */
  const putOut = (from: Doorway, off: number): void => {
    flyer.standAt(
      from.door.x + from.out.x * off,
      from.door.z + from.out.z * off,
      Math.atan2(from.out.x, from.out.z),
    );
  };
  /** In without the town, where there is no room for both. */
  const goWithout = (room: RoomName, from: Doorway, off: number): void => {
    away = true;
    // It got this far, whatever becomes of the page now.
    standing();
    putOut(from, off);
    const spot = spotIn(flyer.whereabouts);
    renderer.forceContextLoss();
    party.leaving();
    goIndoors(room, spot);
  };
  const pub = new Pub(
    app,
    renderer,
    picture,
    sound,
    () => sleevesOf(person.wears),
    {
      opened: () => {
        hush();
        if (!party.round) {
          bar.start();
        }
      },
      left: () => {
        party.pulls(null);
        sound.clap(0.25);
        putOut(samsBar, SAMS.leaves);
      },
      // With no internet it is as well to try it with the town still there.
      without: tight
        ? async () => {
            if (!(await canReach(location.pathname))) {
              return false;
            }
            goWithout("pub", samsBar, SAMS.leaves);
            return true;
          }
        : undefined,
    },
  );
  const salon = new Salon(app, {
    opened: hush,
    left: () => {
      sound.clap(0.25);
      putOut(jennys, SALON.leaves);
    },
    without: tight ? () => goWithout("salon", jennys, SALON.leaves) : undefined,
    quiet: () => sound.muted,
  });
  const bakery = new Bakery(
    app,
    renderer,
    picture,
    sound,
    () => sleevesOf(person.wears),
    {
      opened: hush,
      left: () => {
        sound.clap(0.25);
        putOut(lemonLeaf, BAKERY.leaves);
      },
      // As with the pub.
      without: tight
        ? async () => {
            if (!(await canReach(location.pathname))) {
              return false;
            }
            goWithout("bakery", lemonLeaf, BAKERY.leaves);
            return true;
          }
        : undefined,
    },
  );
  /** How far they are from a door, on their own two feet. */
  const farFrom = (at: THREE.Vector3): number => {
    const {feet, way} = flyer.doing;
    return way === "foot" && Math.abs(feet.y - at.y) < 1.2
      ? Math.hypot(feet.x - at.x, feet.z - at.z)
      : Infinity;
  };
  /** Whether that is near enough to be asked in, with nothing else going on. */
  const canGoIn = (far: number, asks: number): boolean => {
    return (
      far < asks &&
      !flyer.riding &&
      !flyer.driven &&
      !flyer.aboard &&
      !flyer.dressing &&
      race.news.stage === "off"
    );
  };
  const atDoors = (): void => {
    const far = farFrom(samsBar.door);
    // Or it would be in the way of the town, and then thrown away with it.
    if (!tight && far < SAMS.asks * 4) {
      void pub.prepare();
    }
    pub.glass.door(canGoIn(far, SAMS.asks));
    salon.door(canGoIn(farFrom(jennys.door), SALON.asks));
    const off = farFrom(lemonLeaf.door);
    if (!tight && off < BAKERY.asks * 2.5) {
      void bakery.prepare();
    }
    bakery.glass.door(canGoIn(off, BAKERY.asks));
  };
  goAnywhere = () => {
    if (flyer.lucky(map.roads.coords)) {
      sound.puff();
    }
  };
  /** Each comes when it comes, and may be looked at as soon as it has. */
  const warmUp = (thing: THREE.Object3D): Promise<void> =>
    picture.warm(thing, scene, camera).catch(() => {
      // Then it is got ready when it is first seen, as it would have been.
    });
  // Nobody waits for it: it is there by the time they have walked over.
  void kart
    .load()
    .then(() => {
      void warmUp(kart.group);
      if (kart.helmet) {
        person.giveHat(kart.helmet);
      }
      if (kart.looks) {
        previews.kart(kart.looks);
      }
    })
    .catch(() => {
      // Then there is no kart, and everything else is as it was.
    });
  // These were asked for as they were put out, and are here by now.
  void inTurn(async () => {
    await warmUp(herd.group);
    for (const {cat} of cats) {
      await warmUp(cat.mesh);
    }
  });
  void inTurn(() => person.loadGloves()).catch(() => {
    // Then it is their own bare hands on the wheel.
  });
  // Made of paint and not fetched, but they hang a long way off, and would be
  // got ready in the middle of a drive when they come over the hill.
  void warmUp(balloons.group);
  void warmUp(fair.group);
  void inTurn(() => previews.groom());
  void inTurn(async () => previews.cook());
  void inTurn(async () => previews.fair());
  // And as quietly for each of the others. The car on the button is the last of
  // them, as it is that which brings up the button, and the race is in any.
  const bringsButton = (one: Kart): boolean =>
    one.car?.id === PREVIEW.rally.which;
  const others = garage.all.slice(1);
  [
    ...others.filter(k => !bringsButton(k)),
    ...others.filter(bringsButton),
  ].forEach(one => {
    void one
      .load()
      .then(() => {
        void warmUp(one.group);
        if (one.looks && one.car?.id === PREVIEW.rally.which) {
          previews.rally(one.looks);
        }
        if (one.looks && one.bike === onButton) {
          previews.cycle(one.looks);
        }
      })
      .catch(() => {});
  });
  flyer.onEdge = at => barrier.strike(at, camera.position);
  flyer.onSplash = (at, power) => {
    spray.cannonball(at, power);
    sound.splash(power);
  };
  flyer.onSift = (from, ground) => {
    grainFall.pour(from, ground);
    sound.skid("sand");
  };
  flyer.onBang = (bang, leaving) => {
    rush.burst(bang, leaving);
    herd.scare(bang);
    const {x, y, z} = bang.at;
    const on = bang.on === "water" ? "water" : liftsFrom(x, z, y);
    if (leaving) {
      sound.lift(on, bang.power);
    } else if (bang.on !== "water" || bang.power > CANNON.slams) {
      sound.land(on, bang.power);
    } else {
      sound.splash(bang.power);
    }
    if (bang.on === "water") {
      if (leaving) {
        spray.blast(bang.at, bang.power);
      } else {
        spray.cannonball(bang.at, bang.power);
      }
      gulls.scare(bang.at, GULLS.splash);
      waders.scare(bang.at, GULLS.splash);
    }
  };
  flyer.onRush = () => sound.lift("air", 0);
  const race = new Race();
  const run = (friends: SharedRace | null = null): void => {
    shared = friends;
    const {x, z, yaw} = Race.line(friends?.place);
    flyer.standAt(x, z, yaw);
    race.start(friends);
  };
  const board = buildRace(app, race.news, () => {
    // They may still be waiting for the others to say.
    if (!plays.mine && !plays.going && !plays.askRace("", "foot")) {
      run();
    }
  });
  race.onStage = stage => {
    flyer.hold = race.held;
    board.stage(stage);
    if (stage === "marks" || stage === "set") {
      sound.tick(stage === "set");
    } else if (stage === "run") {
      sound.gun();
      gulls.scare(flyer.position, GULLS.gun);
      waders.scare(flyer.position, GULLS.gun);
    } else if (stage === "done") {
      sound.home(race.news.record);
      if (shared?.ride === "foot") {
        shared.home(race.news.time);
      }
    }
  };
  /** In the row along the top, and in the settings for where that has no room. */
  const switches = ["k-sound", ""].map(
    className =>
      new SoundButton({
        muted: sound.muted,
        onToggle: quiet => {
          sound.mute(quiet);
          switches.forEach(one => one.set(quiet));
        },
        className: `ui-interactive ${className}`,
      }),
  );
  app.appendChild(switches[0].root);
  const showDriving = buildDriving(app);
  const carSounds = buildCarSounds(
    app,
    what => sound.hears(what),
    what => {
      const on = !sound.hears(what);
      if (sound.muted) {
        // With all of it off, one of these brings back that and not the other.
        sound.mute(false);
        switches.forEach(one => one.set(false));
        sound.hear(what === "engine" ? "voice" : "engine", false);
      }
      sound.hear(what, on);
      if (what === "voice" && !on) {
        coDriver.hush();
      }
    },
  );
  /** What they chose to look like, while a link has them otherwise: until they
   *  next see to it. */
  let themselves: Look | null = null;
  /** What they are to look like, and then that on them: while they are with
   *  others, with a body, whatever they chose. */
  let worn = person.wears;
  let mustBeSeen = false;
  const putOn = (look: Look): void => {
    worn = look;
    person.wear(mustBeSeen ? seenOrNot(look, false) : look);
    flyer.bare = person.bare;
  };
  flyer.gravity = keptGravity();
  // Once there are houses to hang them from.
  const decorations = new Decorations(map, streets);
  decorations.show(moment);
  scene.add(decorations.group);
  flyer.bare = person.bare;
  const readout = new Readout(hud);
  readout.show(keptDev());
  buildThanks(app, hud);
  flyer.onRead = buildPlaque(app);
  const debug = buildDebug(
    app,
    () => {
      const {x, y, z} = camera.position;
      const size = picture.size;
      return [
        `Kinsale, ${new Date().toISOString()}`,
        `Detail: ${LEVELS[level]} (${askedFor() !== null ? "asked for" : pickedDetail() === null ? "automatic" : "picked"}), eased ${ease.step} of ${EASE.length}, sharpness ${sharpness.share}`,
        `Begins at ${LEVELS[firstLevel(device)]}; before: ${remembered()}`,
        `Drawn at ${size.x}x${size.y}, screen ${screen.width}x${screen.height} at ${window.devicePixelRatio}`,
        `At ${latOf(z).toFixed(5)}, ${lonOf(x).toFixed(5)}, ${y.toFixed(0)} m up, ${flyer.riding ? "on a horse" : flyer.driven ? "driving" : flyer.doing.way}`,
        `Up for ${Math.round(performance.now() / 1000)} s`,
        "",
        ...boxReport(),
        "",
        ...screenLog.report(),
        "",
        ...gauge.report(),
        "",
        `GPU: ${device.gpu}, pictures up to ${device.widest}`,
        `Processors ${window.navigator.hardwareConcurrency ?? "?"}, memory ${device.memory ? `${device.memory} GB` : "not said"}`,
        window.navigator.userAgent,
      ].join("\n");
    },
    buildEdges(app, screenLog),
  );
  const settings = buildDressing(
    app,
    keptLook(),
    flyer.gravity,
    speedsShown,
    keptDev(),
    moment,
    {picked: pickedDetail(), level},
    switches[1].root,
    {
      detail: to => {
        keepDetail(to);
        // To come back to where they are, and not by way of space; and one
        // that is asked for in the address would be in place of this.
        history.replaceState(
          history.state,
          "",
          `${location.pathname}#${spotIn(flyer.whereabouts)}`,
        );
        location.reload();
      },
      debug,
      speeds: shown => {
        speedsShown = shown;
        keepSpeedsShown(shown);
        setSpeeds();
      },
      time: when => {
        moment = when;
        keepMoment(when);
        party.worldChanged();
        decorations.show(when);
        sweep = null;
        shown = sunAt(when);
        sun.shineFrom(daylight(shown));
        paintPage();
        // What takes longest is only done once the finger has stopped.
        clearTimeout(settling);
        settling = setTimeout(relight, 90);
      },
      dev: dev => {
        readout.show(dev);
        keepDev(dev);
      },
      weigh: on => {
        flyer.gravity = on;
        keepGravity(on);
      },
      open: on => {
        race.stop();
        board.hide(on);
        // Down to be looked at, and then back on whatever they were on.
        if (on) {
          herd.hold();
          garage.now.hold();
          if (themselves) {
            putOn(themselves);
            themselves = null;
          }
        }
        flyer.dress(on);
        if (!on) {
          herd.backOn(flyer);
          garage.now.backIn(flyer);
        }
      },
      wear: look => {
        putOn(look);
        keepLook(look);
      },
    },
  );
  // Whoever else is here: see src/together.
  const party = new Party(
    () => themselves ?? worn,
    () => ({moment}),
  );
  const friends = new Friends(
    party,
    {floor: under, garage, balloons, fleet, mine: () => flyer.sails},
    app,
  );
  scene.add(friends.group);
  /** Who they are to be looking at once they have come down. */
  let faces: Friend | null = null;
  const face = (one: Friend): void => {
    // Wherever there was ground for them, which may be the nearest shore.
    const {x, y, z} = one.at;
    const [dx, dz] = [x - flyer.position.x, z - flyer.position.z];
    flyer.yaw = flyer.doing.yaw = Math.atan2(-dx, -dz);
    flyer.pitch = THREE.MathUtils.clamp(
      Math.atan2(y - flyer.doing.feet.y, Math.hypot(dx, dz)),
      -0.1,
      TOGETHER.behind.nod,
    );
  };
  /** Flies there; or is put there `atOnce`, for somebody who has only just come
   *  in from space. */
  const goToFriend = (seat: number, atOnce = false): void => {
    const one = friends.find(seat);
    if (!one?.here || flyer.dressing) {
      return;
    }
    getOff();
    faces = null;
    if (!one.aloft) {
      flyer.flyBeside(one, besideOf(one));
      return;
    }
    // Behind them, as there is nothing up there to stand on. With gravity it is
    // from the ground, and further off the higher they are, looking up. They
    // will have gone on by then, so it is to where they look to be off to.
    const far = Math.hypot(
      one.at.x - flyer.position.x,
      one.at.z - flyer.position.z,
    );
    const takes = atOnce
      ? 0
      : Math.min(
          FLY.swoopLongest,
          FLY.swoopSeconds + (far / 1000) * FLY.swoopSecondsPerKm,
        );
    const {x, y, z} = one.at.clone().addScaledVector(one.going, takes);
    const {back, up, off, most} = TOGETHER.behind;
    const behind = flyer.gravity
      ? THREE.MathUtils.clamp((y - under(x, z, y)) * off, back, most)
      : back;
    const to: Whereabouts = {
      x: x + Math.sin(one.yaw) * behind,
      y: y + up,
      z: z + Math.cos(one.yaw) * behind,
      yaw: one.yaw,
      flies: true,
      pitch: null,
      zoom: null,
      unseen: null,
    };
    if (atOnce) {
      flyer.goBack(to);
    } else {
      flyer.flyBack(to);
    }
    faces = flyer.gravity ? one : null;
  };
  const talk = buildTogether(app, hud, party, friends, seat =>
    goToFriend(seat),
  );
  /** The race they are all in, if they are. */
  let shared: SharedRace | null = null;
  party.onRivals = (n, at, all) => {
    if (shared?.n === n) {
      shared.hearRivals(at, all);
    }
  };
  /** On to the boat of whoever asked, or out behind it in another. */
  const sailWith = ({by, name, which}: Asked, own: boolean): void => {
    const lead = friends.lieOf(by);
    const deck = own ? null : friends.deckOf(by);
    const boat = own ? fleet.like(which) : null;
    if (!lead || !(deck || boat)) {
      talk.say(t("{} is not sailing any more.", name));
      return;
    }
    getOff();
    const {x, z, heading} = lead.lies;
    flyer.standAt(x, z, heading - Math.PI / 2);
    if (deck) {
      flyer.crew(deck);
      return;
    }
    fleet.take(boat!);
    const going = friends.find(by)?.going ?? new THREE.Vector3();
    boat!.comesAfter(lead.lies, going, placeOf(by, party.seat) + 1);
    flyer.standAt(boat!.helm.x, boat!.helm.z, boat!.yaw);
    flyer.sail(boat!);
  };
  const plays = new Plays(party, {
    join: (asked, own) => {
      if (asked.what === "boat") {
        sailWith(asked, own);
      } else if (asked.what === "pint") {
        bar.join(asked.n);
        if (!pub.on) {
          getOff();
          void pub.enter();
        } else {
          pub.again();
        }
      } else if (asked.what !== "race") {
        goTry(asked.what);
      }
    },
    start: start => {
      if (flyer.dressing) {
        return;
      }
      talk.shut();
      contests.behind(() => {
        const {ride} = start;
        shared = new SharedRace(party, friends, start);
        if (ride === "horse") {
          rideAlong(shared);
          return;
        }
        getOff();
        if (ride === "foot") {
          run(shared);
          return;
        }
        const which = machineOf(ride, party.seat);
        const one = (
          ride === "kart" ? garage.karts : garage.all.filter(k => k.bike)
        )[which];
        garage.now = one;
        one.seat(flyer);
        picking = false;
        karting.start("race", one, start.course, shared);
        setSpeeds();
        karting.update(camera.position, 0);
      });
    },
    alone: ({course, ride: on}) => {
      talk.say(t("Nobody else can race just now."));
      contests.behind(() => {
        if (on === "foot") {
          run();
        } else if (on !== "horse") {
          enter("race", course);
        } else if (flyer.riding) {
          ride("racing");
        }
      });
    },
    coming: (name, what) => {
      if (what !== "pint") {
        talk.say(`👋 ${t("{} is coming too!", name)}`);
      }
    },
    home: (seat, n, time) => {
      if (shared?.n === n) {
        shared.hearHome(seat, time);
        // There is nothing along the top in that one to say who is where.
        const name = friends.find(seat)?.who.name;
        if (shared.ride === "foot" && name) {
          talk.say(`🏁 ${name} · ${time.toFixed(2)}`);
        }
      }
    },
    has: ({what, n}) => what === "pint" && party.round?.n === n,
  });
  const asking = buildAsking(app, party, plays);
  const knocking = buildKnocking(app, party);
  const bar = new BarRound(party, plays, pub);
  party.onWorld = (world, who) => {
    const {moment: when} = world;
    if (who && JSON.stringify(sunAt(when)) !== JSON.stringify(sunAt(moment))) {
      talk.say(t("{} changed the time.", who));
    }
    moment = when;
    keepMoment(when);
    decorations.show(when);
    // Across the sky, and not in one jump that nobody here asked for.
    turnTo(when);
    settings.world(when);
  };
  /** They have only just joined, and are to be taken to whoever it was. */
  let joins = false;
  const joinIn = async (code: string): Promise<void> => {
    // Out of the address, or opening the page again tomorrow would be to look
    // for a game that is long over.
    history.replaceState(null, "", location.pathname + location.search);
    await party.join(code);
    if (!party.on) {
      talk.open();
    }
  };
  party.onJoined = () => {
    joins = true;
    talk.shut();
  };
  window.addEventListener("pagehide", () => party.leaving());
  const doingNow = (indoors: boolean) => () => {
    const sharing = karting.sharing ?? meeting.sharing;
    return stateOf(
      ...([flyer, herd, garage, balloons, fleet] as const),
      ...([person.wornOver, indoors, sharing] as const),
    );
  };
  const meetFriends = (dt: number): void => {
    party.tick(dt, doingNow(false));
    if (mustBeSeen !== party.together) {
      mustBeSeen = party.together;
      settings.seen(mustBeSeen);
      putOn(worn);
    }
    friends.update(camera, !flyer.dressing, dt);
    talk.update();
    if (faces && !flyer.swooping) {
      if (faces.here) {
        face(faces);
      }
      faces = null;
    }
    plays.tick(dt);
    knocking.update();
    asking.update(
      !flyer.dressing &&
        !salon.on &&
        !bakery.on &&
        ![karting.stage, meeting.stage, race.news.stage].some(stage =>
          ["grid", "marks", "set", "run"].includes(stage),
        ),
    );
    const {present} = friends;
    // Whoever has gone in somewhere as well, at the door of it.
    miniMap.others = friends.about.map(({seen, who}) => ({
      x: seen.x,
      z: seen.y,
      colour: TOGETHER.colours[who.seat],
      name: who.name,
    }));
    if (joins && down && present.length > 0) {
      joins = false;
      goToFriend(present[0].who.seat, true);
    }
  };
  /** The way in from space is over, and they can be taken anywhere. */
  let down = false;
  let eased = 1;
  let detail = 1;
  const fit = (share: number): void => {
    happened(`sharpness ${share}`);
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const all = share * eased;
    picture.resize(Math.round(size.x * all), Math.round(size.y * all));
  };
  const ease = new Ease(
    less => {
      detail = less.detail;
      water.ease(less.reflect);
      grass.thin(less.grass);
      picture.ease(less.clouds, less.corners);
      eased = less.size;
      fit(sharpness.share);
    },
    () => {
      // One that was asked for says nothing about what it should be given.
      if (askedFor() === null && pickedDetail() === null) {
        tooSlow(level);
      }
    },
  );
  const sharpness: Sharpness = new Sharpness(fit, () => ease.more());

  const resize = (): void => {
    renderer.setPixelRatio(
      dotsToPoint(quality, app.clientWidth, app.clientHeight),
    );
    // Not the window's own width, which on Android is of the whole page and
    // of anything that sticks out of it.
    const {clientWidth: wide, clientHeight: tall} = app;
    renderer.setSize(wide, tall);
    fit(sharpness.share);
    camera.aspect = wide / Math.max(1, tall);
    camera.updateProjectionMatrix();
  };
  drawAfresh(app);
  keepFitted(app, resize);

  let aloft = true;
  let skidding = false;
  const play = (dt: number): void => {
    const {doing, position} = flyer;
    race.update(
      position,
      doing.way === "foot" && !flyer.riding && !flyer.driven && !flyer.aboard,
      dt,
    );
    board.tick();
    spray.update(doing, position, dt);
    beacon.update(flyer.goal(), dt);
    turnSun(dt);
    tours.update(
      camera,
      !flyer.dressing &&
        !picking &&
        !choosing &&
        !karting.on &&
        !meeting.on &&
        race.news.stage !== "marks" &&
        race.news.stage !== "set" &&
        race.news.stage !== "run",
      dt,
    );
    miniMap.update(position, dt);
    sound.skim(Math.max(doing.skim, doing.surge, fleet.heard));
    // Only while there is some of it to be seen: see play/spray.ts.
    sound.froth(doing.way === "swim" ? doing.stir : 0, dt);
    if (burst.update(position, doing, dt)) {
      spray.wet = 1;
      sound.puff();
    }
    person.soak(spray.wet);
    const up = doing.way === "air";
    gulls.update(doing, position, aloft && !up, dt);
    waders.update(doing, position, aloft && !up, dt);
    aloft = up;
    skid.update(doing, dt);
    if (doing.skid && !skidding) {
      sound.skid(loose(doing.feet.x, doing.feet.z, doing.feet.y));
    }
    skidding = doing.skid;
    drops.update(dt);
    barrier.update(position, doing.size, dt);
  };

  const draw = (dt: number): void => {
    if (pub.on || salon.on || bakery.on) {
      party.tick(dt, doingNow(true));
      plays.tick(dt);
      knocking.update();
    }
    if (pub.on) {
      bar.update(dt);
      asking.update(true, "pint");
      pub.draw(dt);
      return;
    }
    if (bakery.on) {
      bakery.draw(dt);
      return;
    }
    if (salon.on) {
      return;
    }
    atDoors();
    friends.begin(dt);
    flyer.update(dt);
    grainFall.step(dt);
    gauge.lap("moving");
    herd.update(flyer, camera.position, dt);
    const {doing} = flyer;
    guest.yaw = doing.yaw;
    guest.sat = doing.cuddle;
    guest.car = flyer.driven && garage.now.car ? garage.now : null;
    guest.still =
      !flyer.driven &&
      flyer.idle &&
      !doing.ready &&
      doing.velocity.lengthSq() < 0.05;
    person.lap(guest.lap);
    cats.forEach(({cat}) => cat.update(guest, dt));
    flyer.wanted = cats.some(({cat}) => cat.rubs);
    const onFoot = !flyer.driven && !flyer.riding && !flyer.aboard;
    dogs.update(
      doing.feet,
      doing.yaw,
      guest.still,
      onFoot,
      person,
      guest.car,
      doing.pets ? doing.yaw : null,
      dt,
    );
    const {eager} = dogs;
    flyer.eager = eager?.at ?? null;
    person.stroked = eager && ((share, out) => eager.stroked(share, out));
    roger?.update(doing.feet, doing.yaw, onFoot, person, dt);
    sound.purr(Math.max(...cats.map(({cat}) => cat.purrs)));
    garage.all.forEach(one => one.update(flyer, camera.position, dt));
    const inside = flyer.driven !== null && flyer.cockpit;
    garage.now.look(inside);
    person.inside = inside;
    karting.update(camera.position, dt);
    const lit = garage.now.used ? garage.now : null;
    shine(lit?.lamps ?? null, karting.lamps);
    garage.all.forEach(one => one.glow(one === lit ? air.lamps.value : 0));
    meeting.update(camera.position, dt);
    rides.tick(meeting);
    contests.tick(karting);
    showDriving(flyer.driven !== null && !garage.now.bike);
    carSounds.tick(
      flyer.driven !== null && garage.now.car !== null && !contests.reading,
    );
    navigator.update(karting, garage.now.car !== null);
    showNotes(navigator);
    offerContests();
    swing(dt);
    dogNames.forEach(({name, tag}, k) =>
      tag.show(
        dogs.eager && dogs.eager === dogs.all[k]
          ? `▼ ${t(`Pet ${name}`)}`
          : t(name),
        // Not over their face, down there with it.
        flyer.dressing || flyer.doing.pets ? null : dogs.tag(k),
        camera,
      ),
    );
    rogerName.show(
      t(ROGER.name),
      flyer.dressing ? null : (roger?.tag ?? null),
      camera,
    );
    for (const {cat, name} of cats) {
      const called = cat.who.name;
      name.show(
        cat.rubs ? `▼ ${t(`Cuddle ${called}`)}` : t(called),
        flyer.dressing ? null : cat.tag,
        camera,
      );
    }
    meetFriends(dt);
    balloons.update(flyer, camera, dt);
    // The cars, and whoever else is here, have said how far off they are too.
    tickUpClose();
    fleet.update(flyer, dt);
    sound.burner(balloons.heard);
    fair.update(flyer, camera, dt);
    shepherd.update(flyer, camera, dt);
    if (shepherd.shearing) {
      person.stroked = shepherd.stroked;
    }
    sound.organ(fair.heard);
    const told = flyer.rides !== null || shepherd.armed;
    if (advised && !told) {
      riding.hint(null);
    }
    advised = told;
    riding.show(
      flyer.dressing
        ? null
        : flyer.floats
          ? "out"
          : flyer.sails || flyer.crews || flyer.rides
            ? "down"
            : shepherd.job && !flyer.riding && !flyer.driven
              ? shepherd.job
              : balloons.near
                ? "balloon"
                : fleet.near
                  ? "boat"
                  : fair.near
                    ? "fair"
                    : flyer.driven
                      ? garage.now.bike
                        ? "down"
                        : "out"
                      : flyer.riding
                        ? "down"
                        : garage.near
                          ? garage.near.bike
                            ? "cycle"
                            : "in"
                          : herd.near
                            ? "up"
                            : null,
      balloons.near
        ? balloons.near.spec.name
        : fair.near
          ? `${fair.near.words.icon} ${t(fair.near.words.name)}`
          : garage.near
            ? garage.near.car?.name
            : herd.called,
    );
    riding.throwing(
      flyer.dressing
        ? null
        : roger?.ready
          ? "chicken"
          : dogs.ready
            ? "stick"
            : null,
    );
    speedPicker.show(
      flyer.dressing || !speedsShown
        ? null
        : flyer.driven
          ? garage.now.bike
            ? null
            : speeds.kart
          : flyer.riding
            ? speeds.horse
            : null,
    );
    pedalling.show(
      flyer.driven && garage.now.bike && stick.enabled ? garage.now.push : null,
    );
    carControls.update(
      flyer.driven !== null &&
        garage.now.bike === null &&
        stick.enabled &&
        // Somebody else has the wheel by then.
        karting.stage !== "home"
        ? garage.now.car
          ? "car"
          : "kart"
        : null,
      garage.now.body.speed,
      stick,
    );
    dressToRide();
    gardenSwing.update(doing.bench, dt);
    plaques.update(doing.feet, dt);
    person.update(
      flyer.doing,
      dt,
      flyer.driven
        ? garage.now.mount
        : flyer.riding
          ? herd.mount
          : (flyer.rides?.mount ?? null),
    );
    shepherd.carry(flyer, person);
    if (flyer.driven && flyer.cockpit && garage.now.bike && !flyer.dressing) {
      person.eyes(camera.position);
    }
    hud.classList.toggle("driving", flyer.driven !== null);
    hud.classList.toggle(HUD.primed, flyer.primed);
    const {car, body, squeal, spec, heard} = garage.now;
    sound.car(flyer.driven && car ? car.voice : null, {
      ...heard,
      limit: spec.gearbox?.limit ?? 1,
      squeal,
      speed: Math.abs(body.speed),
      changing: body.changing > 0,
    });
    sound.kart(
      flyer.driven && !garage.now.car && !garage.now.bike
        ? {
            revs: garage.now.revs,
            gas: Math.abs(garage.now.body.gas),
            squeal: garage.now.squeal,
          }
        : null,
    );
    gauge.lap("animals and cars");
    play(dt);
    gauge.lap("the rest");
    person.group.visible = !flyer.tooClose;
    leafGap.value += (flyer.gap - leafGap.value) * (1 - Math.exp(-6 * dt));
    const under = herd.under ?? garage.now.under;
    if (herd.under) {
      herd.under.visible = !flyer.tooClose;
    }
    const windy =
      flyer.doing.way === "foot"
        ? THREE.MathUtils.smoothstep(flyer.doing.pace, PERSON.windFrom, 1)
        : 0;
    rush.update(
      flyer.position,
      flyer.doing.size,
      flyer.doing.velocity,
      Math.max(flyer.doing.dive, flyer.doing.stoop, flyer.doing.launch, windy),
      windy > 0,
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
    camera.near = inside
      ? garage.now.bike
        ? BIKES.eyes.near
        : RALLY.cockpit.near
      : flyer.floats && flyer.cockpit && !flyer.dressing
        ? BALLOON.eyes.near
        : flyer.rides && flyer.cockpit && !flyer.dressing
          ? FAIR.eyes.near
          : VIEW.near + above * VIEW.nearPerMetre;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sun.update(camera, above);
    sky.position.copy(camera.position);
    water.mesh.position.set(camera.position.x, 0, camera.position.z);
    for (const [group, reach] of [
      [buildings.fine, TRIM.seenFrom],
      [buildings.edges, TRIM.edgesFrom],
      [kerbs, TRIM.kerbsFrom],
      [duggan.fine, TRIM.seenFrom],
      [greenery.hedged, SPECK.hedge * quality.crumbs * detail],
    ] as const) {
      for (const tile of group.children) {
        const {about} = (tile as THREE.Mesh).geometry.userData;
        tile.visible =
          (about as THREE.Sphere).distanceToPoint(camera.position) < reach;
      }
    }
    greenery.update(camera);
    const afloat =
      moorings.distanceToPoint(camera.position) <
      SPECK.boat * quality.crumbs * detail;
    grass.update(camera.position, above);
    gauge.lap("plants");
    renderer.info.reset();
    person.inFront(true);
    figure.draw(
      renderer,
      flyer.doing.size,
      flyer.offGround,
      herd.under ? null : garage.now.bike ? "thin" : "deep",
      under,
      !herd.under && garage.now.bike ? BIKES.shadow.ridden : undefined,
    );
    person.inFront(!inside);
    const fewer = (share: number, tall = 0): void => {
      const metres = quality.crumbs * detail * share;
      thinOut(camera.position, metres, tall);
      harbour.thinOut(camera.position, metres);
    };
    const low: Array<THREE.Mesh> = [];
    sun.draw(renderer, scene, camera, which => {
      const share = SHADOW.detail[which];
      const less =
        quality === QUALITY.high
          ? null
          : [null, SHADOW.middle, SHADOW.wide][which];
      gauge.shadow(which);
      const tall = less ? sun.dotOf(which) * less.least : 0;
      fewer(share, tall);
      terrain.update(camera.position, detail * share * (less?.ground ?? 1));
      greenery.fewer(less?.trees ?? 1);
      if (less) {
        // They are drawn smallest first, and what is too low for one of them is
        // for the next as well.
        low.push(
          ...tooLow(solidParts, tall),
          ...tooLow(greenery.hedged.children, less.hedges ? tall : Infinity),
        );
      }
      // At anchor, and a dot or two long in the widest.
      harbour.group.visible = afloat && which < (less ? 1 : 2);
    });
    harbour.group.visible = afloat;
    greenery.fewer(1);
    castAgain(low);
    gauge.lap("shadows");
    // Before the reflection as well: that is what would be seen from down at
    // the water, and whatever is behind something from up here is behind it
    // from there too.
    unseen.hide(camera, above, [solidParts, greenery.planted.children]);
    gauge.lap("hiding");
    shinePlain(sun.lights[sun.lights.length - 1]);
    water.reflect(
      renderer,
      camera,
      unseen.sea,
      () => {
        // The ripples hide what is missing from it.
        const share =
          unseen.sea > WATER.distant.from ? WATER.distant.share : REFLECTED;
        terrain.update(camera.position, detail * share);
        fewer(share);
        gauge.mirror();
      },
      mirror => {
        distant.swap(mirror, quality.reflection, null, DISTANT.mirrored);
        renderer.render(scene, mirror);
        distant.restore();
      },
    );
    terrain.update(camera.position, detail);
    fewer(1);
    gauge.lap("reflection");
    const hole = flyer.driven
      ? garage.now.bike
        ? PEEPHOLE.bike
        : PEEPHOLE.kart
      : flyer.riding
        ? PEEPHOLE.horse
        : PEEPHOLE.foot;
    // Along a wall, over their feet is out from it and not up.
    const {wall, yaw} = doing;
    const out = -wall * hole.up * doing.size;
    watched.copy(doing.feet);
    // Down in grain, it is the top of that they are stood on, and it is heaped up
    // higher than that in front of them.
    watched.y += flyer.sunk;
    const heap = Math.min(0.5, flyer.sunk);
    watched.x += Math.cos(yaw) * out;
    watched.y += hole.up * doing.size * (1 - Math.abs(wall));
    watched.z -= Math.sin(yaw) * out;
    const wide =
      hole.wide * doing.size * (1 - Math.abs(wall) * (1 - PEEPHOLE.wall));
    peephole.update(
      camera.position,
      watched,
      doing.feet.y + flyer.sunk + heap,
      flyer.tooClose || flyer.bare || inside ? 0 : wide,
    );
    distant.swap(camera, picture.size.y, flyer.opens);
    picture.draw(scene, camera);
    distant.restore();
    gauge.lap("drawing");
    peephole.close();
    unseen.restore();
    dim();
    previews.draw(dt);
  };

  // The first picture is the slow one, as everything has to reach the graphics
  // card for it. So it is drawn behind the cloud: one from where the swoop
  // ends, and one from where it starts, which sees other parts of the town.
  // Asking for a dot of it back waits until the card is really done, or the
  // way through the cloud would stick while it caught up.
  await arrival.step(DONE.drawn);
  await nearOnesHere();
  // They may be going on a tour, which is fetched while the last of this is done.
  const tourCode = tourIn(location.hash);
  let landed: () => void = () => {};
  const onLanding = new Promise<void>(done => (landed = done));
  void onLanding.then(() => (down = true));
  // What is not the town itself comes now, and not while it is being built.
  void onLanding.then(letCome);
  const invited = invitedTo(location.hash);
  if (!party.resume(invited) && invited) {
    void joinIn(invited);
  }
  // It may have been in the bar that they last were. They are not now.
  party.pulls(null);
  if (tourCode) {
    void tours.open(tourCode, onLanding);
  } else {
    tours.resume();
  }
  const goBack = (to: Whereabouts): void => {
    if (to.unseen !== null) {
      const own = themselves ?? worn;
      const look = seenOrNot(own, to.unseen);
      themselves = look === own ? null : own;
      putOn(look);
    }
    flyer.goBack(to);
  };
  if (sentTo) {
    goBack(sentTo);
  }
  window.addEventListener("hashchange", () => {
    if (import.meta.env.DEV && (near || nearIn(location.hash))) {
      // What was left out is not there to go to.
      location.reload();
      return;
    }
    const code = tourIn(location.hash);
    if (code) {
      void tours.open(code, Promise.resolve());
      return;
    }
    const invited = invitedTo(location.hash);
    if (invited) {
      if (party.code !== invited) {
        void joinIn(invited);
      }
      return;
    }
    const next = placeIn(location.hash);
    if (next && !flyer.hold && !flyer.dressing) {
      goBack(next);
    }
  });
  // Not for ever: some never say that they are ready.
  await Promise.race([
    picture.prepare(scene, camera),
    new Promise(done => setTimeout(done, ARRIVAL.prepare * 1000)),
  ]);
  draw(0);
  if (sentTo) {
    flyer.goBack(sentTo);
  } else if (!arrival.still) {
    flyer.comeIn(new THREE.Vector3(...firstAt), ARRIVAL.swoop);
  }
  draw(0);
  const gl = renderer.getContext();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  await arrival.land();
  if (import.meta.env.DEV) {
    // With those that arrival.step() makes, this is where the time went.
    performance.mark("kinsale ready");
  }

  const address = new Address();
  const hung = new Hung(renderer.getContext() as WebGL2RenderingContext);
  keepBox(
    () =>
      `${LEVELS[level]}, drawn at ${picture.size.x}x${picture.size.y}, eased ${ease.step}, ${gauge.short}`,
  );
  let last = performance.now();
  const frame = (now: number): void => {
    if (away || lost) {
      return;
    }
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
    last = now;
    // Asked for first: one that goes wrong would otherwise be the last.
    requestAnimationFrame(frame);
    gauge.begin(now);
    draw(dt);
    gauge.end();
    if (hung.since(now)) {
      lost = true;
      giveWay();
      return;
    }
    // How quickly the dogs are drawn says nothing about the town.
    if (salon.on) {
      return;
    }
    sharpness.frame(now);
    readout.frame(now, flyer.position, flyer.yaw, flyer.goal());
    // Held, they are only being shown something. And with only part of the
    // town built, the address is what says which.
    if (!near && !flyer.hold && !flyer.dressing) {
      address.frame(now, () => flyer.whereabouts, tours.addressed);
    }
  };
  requestAnimationFrame(frame);
  void peephole.prepare(() => picture.prepare(scene, camera));
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      // Not before: on the way in from space the sky is black.
      paintPage();
      arrival.leave();
    }),
  );
  setTimeout(
    landed,
    sentTo || arrival.still ? 0 : ARRIVAL.swoop.seconds * 1000,
  );
  // Not at once: the last of it is only drawn as the camera comes in.
  void Promise.all([
    new Promise(done => setTimeout(done, ARRIVAL.settled * 1000)),
    // Nor before all that comes after it has come.
    inTurn(async () => {}),
  ]).then(() => {
    steady = true;
    standing();
  });

  if (import.meta.env.DEV) {
    // The whole toolkit for poking at it from the console.
    Object.assign(window, {
      kinsale: {
        scene,
        camera,
        fly,
        gauge,
        person,
        race,
        gulls,
        spray,
        burst,
        cloudOver,
        draw,
        map,
        renderer,
        buildings,
        audit: () => audit(map, buildings, streets, greenery),
        lowWalls,
        seats,
        barrier,
        herd,
        balloons,
        fair,
        shepherd,
        cat: cats[0].cat,
        jaeger: cats[1].cat,
        dogs,
        meeting,
        tours,
        roger,
        kart,
        garage,
        party,
        friends,
        plays,
        settings,
        pub,
        salon,
        bakery,
        karting,
        navigator,
        sound,
        doors,
        stems,
        slides,
        greenery,
        harbour,
        fleet,
        decorations,
        streets,
        sun,
        air,
        picture,
        unseen,
        peephole,
        previews,
        solidParts,
        sharpness,
        ease,
        level,
        water,
        terrain,
      },
    });
  }
}

void start();
