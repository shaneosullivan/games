import {tapAnyway} from "../../../shared/tapAnyway";
import {SALON} from "../config";
import {canReach} from "../core/trip";
import {t} from "../core/words";
import {buildWaiting} from "./waiting";

// A visit to Jenny's: the button at the door, and then Pets, the dog groomer's
// game in the folder next to this one, over the top of the town.
//
// It is the whole of that game, as it is by itself, in a frame: the two have
// nothing to do with each other but where the door is. The build puts it in
// grooming/ beside this page (tools/grooming.mjs). None of it is fetched before
// somebody goes in, and all of it is let go when they come out, as a tablet has
// little room to spare with the town up. What they say to each other is in
// pets/src/core/host.ts.

const PAGE = "./grooming/index.html";

const CSS = `
.k-salon-ask { position: absolute; left: 0; right: 0; margin: auto;
  width: fit-content; top: calc(calc(env(safe-area-inset-top) + 12px) + 62px);
  min-height: 60px; padding: 0 30px; border: 0; border-radius: 999px;
  color: #fff; background: #8a3f9c; touch-action: none;
  font: 700 22px/1.25 system-ui, -apple-system, sans-serif;
  box-shadow: 0 6px 24px rgba(0,20,40,0.35);
  -webkit-tap-highlight-color: transparent;
  animation: k-salon-in 260ms cubic-bezier(0.34,1.7,0.5,1); }
.k-salon-ask[hidden] { display: none; }
.k-salon-ask:active { background: #6b2a7a; }
.k-salon { position: absolute; inset: 0; z-index: 60; opacity: 0;
  font: 700 18px/1.25 system-ui, -apple-system, sans-serif;
  transition: opacity 260ms; }
.k-salon.shut { opacity: 1; }
.k-salon iframe { position: absolute; inset: 0; width: 100%; height: 100%;
  border: 0; }
.k-salon .k-bath { transition: opacity 320ms; }
.k-salon.ready .k-bath { opacity: 0; pointer-events: none; }
@keyframes k-salon-in { from { transform: scale(0.5); opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .k-salon-ask { animation: none; } }
`;

const after = (seconds: number): Promise<void> =>
  new Promise(done => setTimeout(done, seconds * 1000));

export class Salon {
  /** They are in there, and nothing of the town is to be drawn. */
  on = false;
  private readonly ask = document.createElement("button");
  private room: HTMLElement | null = null;
  private frame: HTMLIFrameElement | null = null;
  private onReady: () => void = () => {};

  constructor(
    private readonly host: HTMLElement,
    private readonly does: {
      opened(): void;
      left(): void;
      /** Whether the sound is off out here, as it is to be in there then. */
      quiet(): boolean;
      /** Goes in by way of another page, if there is no room in this one. */
      without?(): void;
      /** All of it has been let go. */
      gone?(): void;
    },
  ) {
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.append(style);
    const {ask} = this;
    ask.type = "button";
    ask.className = "k-salon-ask ui-interactive";
    ask.textContent = `🐶 ${t("Go In")}`;
    ask.hidden = true;
    ask.addEventListener("pointerdown", e => e.stopPropagation());
    ask.addEventListener("click", () => void this.enter());
    tapAnyway(ask);
    host.append(ask);
    window.addEventListener("keydown", e => {
      if (e.repeat || e.metaKey || e.ctrlKey) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "e" && !ask.hidden) {
        void this.enter();
      } else if (key === "escape" && this.room) {
        void this.leave();
      }
    });
    window.addEventListener("message", e => {
      if (
        e.origin !== location.origin ||
        !this.frame ||
        e.source !== this.frame.contentWindow
      ) {
        return;
      }
      if (e.data?.pets === "ready") {
        this.onReady();
      } else if (e.data?.pets === "leave") {
        void this.leave();
      }
    });
  }

  /** Standing at the door, in the street. */
  door(on: boolean): void {
    if (this.ask.hidden === on) {
      this.ask.hidden = !on;
    }
  }

  /** `already` is if they were on their way in when the page opened: then there
   *  is nothing to fade from. */
  async enter(already = false): Promise<void> {
    if (this.room) {
      return;
    }
    this.ask.hidden = true;
    this.does.opened();
    const {least, most} = SALON.waits;
    const room = document.createElement("div");
    room.className = "k-salon ui-interactive";
    const waiting = buildWaiting(() => void this.leave());
    room.append(waiting.root);
    for (const kind of ["pointerdown", "wheel"]) {
      room.addEventListener(kind, e => e.stopPropagation(), {passive: true});
    }
    this.room = room;
    room.style.transition = already ? "none" : "";
    this.host.append(room);
    void room.offsetWidth;
    room.classList.add("shut");
    // The town goes on until it is covered up.
    await after(already ? 0 : 0.27);
    room.style.transition = "";
    this.on = true;
    const {without} = this.does;
    if (without) {
      const there = await canReach(PAGE);
      if (this.room === room) {
        // The dog stays in the bath until this page is gone.
        (there ? without : waiting.sorry)();
      }
      return;
    }

    const frame = document.createElement("iframe");
    frame.title = t("Jenny's Grooming Salon");
    frame.allow = "autoplay; clipboard-write; web-share; fullscreen";
    const ready = new Promise<boolean>(done => {
      this.onReady = () => done(true);
      setTimeout(() => done(false), most * 1000);
    });
    const quiet = this.does.quiet() ? "&quiet" : "";
    // As `wordsIn` left it, and so what everything out here is in.
    const {lang} = document.documentElement;
    frame.src = `${PAGE}?in=kinsale&language=${lang}${quiet}`;
    this.frame = frame;
    // Under the dog in the bath, which it is seen through when it is there.
    room.prepend(frame);
    const [came] = await Promise.all([ready, after(least)]);
    // They may have gone again, and even come back.
    if (this.room !== room) {
      return;
    }
    if (!came) {
      this.close();
      waiting.sorry();
      return;
    }
    room.classList.add("ready");
    frame.focus();
    await after(0.35);
    waiting.root.remove();
  }

  /** Lets go of the game, and of all that it has on the graphics card. */
  private close(): void {
    const {frame} = this;
    this.frame = null;
    if (frame) {
      frame.src = "about:blank";
      frame.remove();
    }
  }

  private async leave(): Promise<void> {
    const {room} = this;
    // Not while it is still closing over the town, or going already.
    if (!room || !this.on) {
      return;
    }
    this.on = false;
    this.does.left();
    window.focus();
    room.classList.remove("shut");
    await after(0.27);
    this.close();
    room.remove();
    this.room = null;
    this.does.gone?.();
  }
}
