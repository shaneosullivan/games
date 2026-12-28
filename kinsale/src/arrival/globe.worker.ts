import {Globe, GlobePictures} from "./globe";

// Draws the way down to Kinsale away from the page, which is busy building the
// town and stops dead for a second at a time while it does: see arrival.ts.

export type ToGlobe =
  | {
      say: "start";
      canvas: OffscreenCanvas;
      pictures: GlobePictures;
      width: number;
      height: number;
    }
  | {say: "resize"; width: number; height: number}
  | {say: "headFor"; goal: number}
  | {say: "land"}
  | {say: "leave"};

/** "flying" once there is an Earth to see; "grey" when the cloud fills the
 *  view; "failed" if there is no drawing it. */
export type FromGlobe = "flying" | "grey" | "failed";

// The page's own types are loaded here, not a worker's.
const page = self as unknown as {
  postMessage(message: FromGlobe): void;
  close(): void;
  onmessage: ((e: MessageEvent<ToGlobe>) => void) | null;
  requestAnimationFrame?(draw: (now: number) => void): void;
};

let globe: Globe | null = null;
let flying = false;

const next = (draw: (now: number) => void): void => {
  if (page.requestAnimationFrame) {
    page.requestAnimationFrame(draw);
  } else {
    setTimeout(() => draw(performance.now()), 16);
  }
};

const draw = (now: number): void => {
  if (globe?.frame(now)) {
    page.postMessage("grey");
    return;
  }
  if (globe?.ready && !flying) {
    flying = true;
    // Once that picture is on the screen.
    next(() => page.postMessage("flying"));
  }
  next(draw);
};

page.onmessage = ({data}) => {
  if (data.say === "start") {
    try {
      globe = new Globe(data.canvas, data.pictures);
    } catch {
      page.postMessage("failed");
      return;
    }
    globe.resize(data.width, data.height);
    next(draw);
  } else if (data.say === "resize") {
    globe?.resize(data.width, data.height);
  } else if (data.say === "headFor") {
    globe?.headFor(data.goal);
  } else if (data.say === "leave") {
    // Stopping a worker leaves its pictures on the graphics card until the
    // browser gets round to them, just when the town needs the room.
    globe?.dispose();
    globe = null;
    page.close();
  } else {
    globe?.land();
  }
};
