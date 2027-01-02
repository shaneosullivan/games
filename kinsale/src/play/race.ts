import * as THREE from "three";
import {FIELD, RACE} from "../config";
import {onTrack} from "../world/school";

// Once round the school's running track, against the clock. The line is the one
// painted at the start of the home straight. How far round they are only goes
// up while they are on the track and going the right way, so there is no way
// over the grass; and nobody is told off: a race not finished is only stopped.

const KEPT = "kinsale.lap";

/** The middle lane, which is what a lap is measured along. */
const LANE = FIELD.outer - (FIELD.lanes * FIELD.laneWidth) / 2;
const BEND = Math.PI * LANE;
const LAP = FIELD.straight * 4 + BEND * 2;

/** How far round it a place is from the line, metres. */
function along(x: number, z: number): number {
  const [ux, uz] = FIELD.along;
  const u = (x - FIELD.x) * ux + (z - FIELD.z) * uz;
  const v = (z - FIELD.z) * ux - (x - FIELD.x) * uz;
  const {straight} = FIELD;
  if (u > straight) {
    return straight * 2 + LANE * Math.atan2(u - straight, v);
  }
  if (u < -straight) {
    // From the far straight, at nothing, round to the line.
    const a = Math.atan2(-straight - u, -v);
    return straight * 4 + BEND + LANE * a;
  }
  return v > 0 ? u + straight : straight * 3 + BEND - u;
}

export type Stage = "off" | "ready" | "marks" | "set" | "run" | "done";

export interface RaceNews {
  stage: Stage;
  /** Seconds so far, or in the end. */
  time: number;
  /** The best there has been, or 0. */
  best: number;
  /** That was it. */
  record: boolean;
  /** They have gone off the track, and nothing counts until they are back. */
  lost: boolean;
}

/** When the gun is, by a clock that several screens have. */
export interface Gun {
  readonly at: number;
  now(): number;
}

export class Race {
  readonly news: RaceNews;
  /** Told as each of these happens. */
  onStage: (stage: Stage) => void = () => {};
  private left = 0;
  private gone = 0;
  private last = 0;
  private stuck = 0;
  private shared: Gun | null = null;
  private clock = 0;

  constructor() {
    let best = 0;
    try {
      best = Number(localStorage.getItem(KEPT)) || 0;
    } catch {
      // Nothing kept: the first will be the best.
    }
    this.news = {stage: "off", time: 0, best, record: false, lost: false};
  }

  /** Where to stand, and the way to face, as the camera's yaw. With friends each
   *  has a lane: the middle one, and then those either side of it. */
  static line(place = 0): {x: number; z: number; yaw: number} {
    const [ux, uz] = FIELD.along;
    // Their toes behind it.
    const u = -FIELD.straight - 0.35;
    const aside = Math.ceil(place / 2) * (place % 2 ? 1 : -1);
    const lane = LANE + aside * FIELD.laneWidth;
    return {
      x: FIELD.x + ux * u - uz * lane,
      z: FIELD.z + uz * u + ux * lane,
      yaw: Math.atan2(-ux, -uz),
    };
  }

  private go(stage: Stage, seconds = 0): void {
    this.news.stage = stage;
    this.left = seconds;
    this.onStage(stage);
  }

  /** They have asked for one, and are on the line. With friends the gun is at one
   *  moment for all of them. */
  start(shared: Gun | null = null): void {
    this.shared = shared;
    this.clock = shared?.now() ?? 0;
    Object.assign(this.news, {time: 0, record: false, lost: false});
    this.gone = -0.35;
    this.last = LAP - 0.35;
    this.stuck = 0;
    this.go(
      "marks",
      shared
        ? Math.max(0, shared.at - this.clock - RACE.gun[1])
        : RACE.marks + RACE.set,
    );
  }

  stop(): void {
    if (this.news.stage !== "off") {
      this.go("off");
    }
  }

  /** Whether they have to stay where they are. */
  get held(): boolean {
    return this.news.stage === "marks" || this.news.stage === "set";
  }

  update(at: THREE.Vector3, onFoot: boolean, dt: number): void {
    const {news, shared} = this;
    if (shared) {
      // By that, a screen that was slow for a moment is not behind from then on.
      const now = shared.now();
      dt = now - this.clock;
      this.clock = now;
    }
    const here = onFoot && onTrack(at.x, at.z);
    this.left -= dt;
    switch (news.stage) {
      case "off":
        if (here) {
          this.go("ready");
        }
        return;
      case "ready":
        if (!here) {
          this.go("off");
        }
        return;
      case "marks":
        if (this.left < 0) {
          this.go(
            "set",
            shared
              ? shared.at - this.clock
              : THREE.MathUtils.lerp(...RACE.gun, Math.random()),
          );
        }
        return;
      case "set":
        if (this.left < 0) {
          this.go("run");
          news.time = shared ? this.clock - shared.at : 0;
        }
        return;
      case "done":
        if (this.left < 0 || !onFoot) {
          this.go("off");
        }
        return;
      case "run":
    }
    news.time += dt;
    const now = along(at.x, at.z);
    let on = now - this.last;
    on -= LAP * Math.round(on / LAP);
    const counts = here && Math.abs(on) < RACE.skip;
    if (counts) {
      this.last = now;
      this.gone += on;
    }
    this.stuck = counts && on > 0.01 ? 0 : this.stuck + dt;
    news.lost = !counts && this.stuck > 0.4;
    if (this.stuck > RACE.patience) {
      this.go("off");
      return;
    }
    if (this.gone < LAP) {
      return;
    }
    // Not to the end of this frame, but to when they were on the line.
    if (on > 0) {
      news.time -= (dt * (this.gone - LAP)) / on;
    }
    // Hundredths, as it is shown: or the same time twice could be a record.
    news.time = Math.round(news.time * 100) / 100;
    news.record = news.best === 0 || news.time < news.best;
    news.lost = false;
    if (news.record) {
      news.best = news.time;
      try {
        localStorage.setItem(KEPT, String(news.best));
      } catch {
        // It stands until the page is closed.
      }
    }
    this.go("done", RACE.shows);
  }
}
