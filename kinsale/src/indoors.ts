import * as THREE from "three";
import {QUALITY} from "./config";
import {levelToTry} from "./core/careful";
import {keepMoment, keptMoment} from "./core/clock";
import {
  LEVELS,
  askedFor,
  dotsToPoint,
  firstLevel,
  lookAtDevice,
} from "./core/device";
import {keepFitted} from "./core/fitted";
import {placeIn} from "./core/placeLink";
import {Sound} from "./core/sound";
import {type RoomName, goOutdoors} from "./core/trip";
import {keptLook} from "./person/look";
import {Pub, sleevesOf} from "./pub/visit";
import {daylight} from "./render/daylight";
import {Picture} from "./render/picture";
import {buildRenderer} from "./render/renderer";
import {Sharpness} from "./render/sharpness";
import {sunAt} from "./render/solar";
import {Bakery} from "./bakery/visit";
import {Salon} from "./salon/visit";
import {BarRound} from "./together/barRound";
import {Party, type World} from "./together/party";
import {Plays} from "./together/plays";
import {indoorsAt} from "./together/state";
import {buildAsking} from "./ui/asking";
import {buildKnocking} from "./ui/knocking";
import {sayTrouble} from "./ui/trouble";

// The page with only a room in it, and none of the town: see core/trip.ts.

export function goInto(room: RoomName, app: HTMLElement): void {
  if (room === "salon") {
    const sound = new Sound();
    const salon = new Salon(app, {
      opened() {},
      left() {},
      gone: goOutdoors,
      quiet: () => sound.muted,
    });
    void salon.enter(true);
  } else {
    intoRoom(room, app);
  }
}

function intoRoom(room: RoomName, app: HTMLElement): void {
  const device = lookAtDevice();
  if (!device) {
    sayTrouble("cannot");
    return;
  }
  const level = askedFor() ?? levelToTry(firstLevel(device)).level;
  const quality = QUALITY[LEVELS[level]];
  const renderer = buildRenderer(app);
  let out = false;
  // Taken back while this was put away, say. There is always the street.
  renderer.domElement.addEventListener("webglcontextlost", () => {
    if (!out) {
      goOutdoors();
    }
  });
  // How light it is out there is how the picture is developed.
  daylight(sunAt(keptMoment()));
  const picture = new Picture(renderer, quality);
  const fit = (share: number): void => {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    picture.resize(Math.round(size.x * share), Math.round(size.y * share));
  };
  const sharpness: Sharpness = new Sharpness(fit, () => false);
  keepFitted(app, () => {
    renderer.setPixelRatio(
      dotsToPoint(quality, app.clientWidth, app.clientHeight),
    );
    renderer.setSize(app.clientWidth, app.clientHeight);
    fit(sharpness.share);
  });
  // Still with the others, if they were: each page has to find them again.
  const keep = ({moment}: World): void => {
    keepMoment(moment);
  };
  const party = new Party(keptLook, () => ({
    moment: keptMoment(),
  }));
  party.onWorld = keep;
  const knocking = buildKnocking(app, party);
  const door = placeIn(location.hash);
  const here = indoorsAt(door?.x ?? 0, door?.z ?? 0);
  const street = {
    opened() {},
    left() {
      out = true;
      party.pulls(null);
      party.leaving();
      // The town is to have all of it.
      renderer.domElement.remove();
      renderer.forceContextLoss();
      goOutdoors();
    },
  };
  const sound = new Sound();
  if (room === "bakery") {
    const bakery = new Bakery(
      app,
      renderer,
      picture,
      sound,
      () => sleevesOf(keptLook()),
      street,
    );
    party.resume(null);
    window.addEventListener("pagehide", () => party.leaving());
    keepDrawing(dt => {
      party.tick(dt, () => here);
      knocking.update();
      if (bakery.on) {
        renderer.info.reset();
        bakery.draw(dt);
        sharpness.frame(performance.now());
      }
      return !out;
    });
    void bakery.enter();
    if (import.meta.env.DEV) {
      Object.assign(window, {kinsale: {bakery, renderer, picture, party}});
    }
    return;
  }
  const pub = new Pub(
    app,
    renderer,
    picture,
    sound,
    () => sleevesOf(keptLook()),
    street,
  );
  const plays = new Plays(party, {
    join: ({what, n}) => {
      if (what === "pint") {
        bar.join(n);
        pub.again();
      }
    },
    start() {},
    alone() {},
    coming() {},
    home() {},
    has: ({n}) => party.round?.n === n,
  });
  const asking = buildAsking(app, party, plays);
  const bar = new BarRound(party, plays, pub);
  party.resume(null);
  window.addEventListener("pagehide", () => party.leaving());
  keepDrawing(dt => {
    party.tick(dt, () => here);
    knocking.update();
    plays.tick(dt);
    bar.update(dt);
    asking.update(pub.on, "pint");
    if (pub.on) {
      renderer.info.reset();
      pub.draw(dt);
      sharpness.frame(performance.now());
    }
    return !out;
  });
  void pub.enter();
  if (import.meta.env.DEV) {
    Object.assign(window, {kinsale: {pub, renderer, picture, party, plays}});
  }
}

/** `frame` for every frame, with the seconds since the last, until it says that
 *  they have gone. */
function keepDrawing(frame: (dt: number) => boolean): void {
  let last = performance.now();
  const next = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
    last = now;
    if (frame(dt)) {
      requestAnimationFrame(next);
    }
  };
  requestAnimationFrame(next);
}
