import * as THREE from "three";
import {QUALITY} from "./config";
import {levelToTry} from "./core/careful";
import {keptMoment} from "./core/clock";
import {LEVELS, askedFor, firstLevel, lookAtDevice} from "./core/device";
import {keepFitted} from "./core/fitted";
import {Sound} from "./core/sound";
import {type RoomName, goOutdoors} from "./core/trip";
import {keptLook} from "./person/look";
import {Pub, sleevesOf} from "./pub/visit";
import {daylight} from "./render/daylight";
import {Picture} from "./render/picture";
import {buildRenderer} from "./render/renderer";
import {Sharpness} from "./render/sharpness";
import {sunAt} from "./render/solar";
import {Salon} from "./salon/visit";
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
    intoPub(app);
  }
}

function intoPub(app: HTMLElement): void {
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
      Math.min(window.devicePixelRatio, quality.pixelRatio),
    );
    renderer.setSize(app.clientWidth, app.clientHeight);
    fit(sharpness.share);
  });
  const pub = new Pub(
    app,
    renderer,
    picture,
    new Sound(),
    () => sleevesOf(keptLook()),
    {
      opened() {},
      left() {
        out = true;
        // The town is to have all of it.
        renderer.domElement.remove();
        renderer.forceContextLoss();
        goOutdoors();
      },
    },
  );
  let last = performance.now();
  const frame = (now: number): void => {
    if (out) {
      return;
    }
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
    last = now;
    if (pub.on) {
      renderer.info.reset();
      pub.draw(dt);
      sharpness.frame(now);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  void pub.enter();
  if (import.meta.env.DEV) {
    Object.assign(window, {kinsale: {pub, renderer, picture}});
  }
}
