import type {Album, Photo, Shared} from "../core/album";
import {t, write, written} from "../core/words";
import {GLYPH} from "./icons";
import {button, wordButton} from "./panel";

/** Saving goes through the tablet's own share sheet, where there is one. */
export function saveButton(src: string): HTMLButtonElement | null {
  const bytes = Uint8Array.from(atob(src.split(",")[1]), c => c.charCodeAt(0));
  const file = new File([bytes], "my-dog.jpg", {type: "image/jpeg"});
  if (!navigator.canShare?.({files: [file]})) {
    return null;
  }
  return wordButton("big quiet", "Save", () => {
    navigator.share({files: [file]}).catch(() => {});
  });
}

interface GalleryEvents {
  /** Something was tapped. */
  tap: () => void;
  /** A picture was thrown away. */
  changed: () => void;
  /** A shared one is to be looked at. */
  visit: (id: string) => void;
}

type Side = "taken" | "shared";

const TITLES: Record<Side, string> = {
  taken: "My pictures",
  shared: "Shared",
};

/** A room with every photograph up on the wall, and another with those that
 *  were shared. Tap one to walk up to it. */
export class Gallery {
  readonly root = document.createElement("div");
  private readonly tabs = {} as Record<Side, HTMLButtonElement>;
  private side: Side = "taken";
  private readonly wall = document.createElement("div");
  private readonly close: HTMLButtonElement;
  /** The one being looked at. */
  private near: HTMLElement | null = null;

  constructor(
    private readonly album: Album,
    private readonly on: GalleryEvents,
  ) {
    this.root.className = "gallery hidden";
    const title = document.createElement("h1");
    write(title, "My dogs");
    this.wall.className = "wall";
    this.close = button("round shut", "Close", GLYPH.shut, () => {
      on.tap();
      if (this.near) {
        this.back();
      } else {
        this.root.classList.add("hidden");
        this.wall.replaceChildren();
      }
    });
    const tabs = document.createElement("div");
    tabs.className = "sides";
    for (const side of ["taken", "shared"] as const) {
      const tab = wordButton("side-tab", TITLES[side], () => {
        on.tap();
        this.side = side;
        this.wall.scrollTop = 0;
        this.fill();
      });
      this.tabs[side] = tab;
      tabs.append(tab);
    }
    this.root.append(title, tabs, this.wall, this.close);
  }

  get isOpen(): boolean {
    return !this.root.classList.contains("hidden");
  }

  async open(): Promise<void> {
    this.root.classList.remove("hidden");
    this.wall.scrollTop = 0;
    await this.album.ready;
    this.fill();
  }

  /** Something on the wall has gone. */
  refresh(): void {
    if (this.isOpen) {
      this.fill();
    }
  }

  private fill(): void {
    for (const side of ["taken", "shared"] as const) {
      this.tabs[side].classList.toggle("on", side === this.side);
    }
    if (this.side === "shared") {
      this.fillShared();
      return;
    }
    const {photos} = this.album;
    this.wall.classList.toggle("empty", photos.length === 0);
    if (photos.length === 0) {
      this.wall.innerHTML = `<p>${written("bdi", "No pictures yet!")}<span>${GLYPH.camera}</span>${written("bdi", "Press the camera to take one of your dog.")}</p>`;
      return;
    }
    this.wall.replaceChildren(
      ...photos.map(photo => {
        const b = button(
          "framed",
          photo.name || "A dog",
          `<img alt="" src="${photo.small}" />${written("b", photo.name || "My dog")}`,
          () => {
            this.on.tap();
            this.look(photo);
          },
        );
        return b;
      }),
    );
  }

  private fillShared(): void {
    const {shared} = this.album;
    this.wall.classList.toggle("empty", shared.length === 0);
    if (shared.length === 0) {
      this.wall.innerHTML = `<p>${written("bdi", "Nothing shared yet!")}<span>${GLYPH.camera}</span>${written("bdi", "Take a picture of your dog and press Share.")}</p>`;
      return;
    }
    this.wall.replaceChildren(
      ...shared.map(one => {
        const b = button("framed", one.name, "", () => {
          this.on.tap();
          this.on.visit(one.id);
        });
        const img = document.createElement("img");
        img.alt = "";
        img.src = one.small;
        b.append(img, this.caption(one));
        return b;
      }),
    );
  }

  /** What it was called, or what kind it is. */
  private caption({called, name}: Shared): HTMLElement {
    const label = document.createElement("b");
    if (called) {
      // Somebody's own word, so it is not changed into Korean.
      label.textContent = called;
    } else {
      write(label, name);
    }
    return label;
  }

  private back(): void {
    this.near?.remove();
    this.near = null;
  }

  private look(photo: Photo): void {
    this.back();
    const {photos} = this.album;
    const box = document.createElement("div");
    box.className = "near";
    this.near = box;
    const picture = document.createElement("figure");
    const img = document.createElement("img");
    // The little one until the big one comes, so there is never a gap.
    img.src = photo.small;
    img.alt = t(photo.name);
    const label = document.createElement("figcaption");
    write(label, photo.name || "My dog");
    picture.append(img, label);
    const row = document.createElement("div");
    row.className = "row";
    const step = (by: number): void => {
      this.on.tap();
      const at = photos.indexOf(photo) + by;
      this.look(photos[(at + photos.length) % photos.length]);
    };
    const bin = button("round", "Throw away", GLYPH.bin, () => {
      this.on.tap();
      this.ask(row, photo);
    });
    row.append(bin);
    if (photos.length > 1) {
      row.prepend(button("round", "Last picture", GLYPH.back, () => step(-1)));
      row.append(button("round", "Next picture", GLYPH.on, () => step(1)));
    }
    box.append(picture, row);
    this.root.insertBefore(box, this.close);
    this.album
      .big(photo.id)
      .catch(() => photo.small)
      .then(src => {
        if (this.near !== box) {
          return;
        }
        img.src = src;
        const save = saveButton(src);
        if (save) {
          bin.after(save);
        }
      });
  }

  /** It cannot be got back, so it is asked about first. */
  private ask(row: HTMLElement, photo: Photo): void {
    const was = [...row.children];
    row.replaceChildren(
      wordButton("big quiet", "Keep it", () => {
        this.on.tap();
        row.replaceChildren(...was);
      }),
      wordButton("big", "Throw it away", () => {
        this.on.tap();
        this.album.remove(photo.id);
        this.on.changed();
        this.back();
        this.fill();
      }),
    );
  }
}
