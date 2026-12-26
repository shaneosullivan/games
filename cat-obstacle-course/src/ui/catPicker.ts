import {t} from "../core/words";
import {BREEDS, type Breed} from "../cat/breeds";

/**
 * The first screen: which cat to be, and off you go. The real cat stands in
 * the middle of it and changes as you choose, so the panels keep to the top
 * and the bottom.
 */
export class CatPicker {
  readonly root: HTMLDivElement;
  private readonly buttons = new Map<Breed, HTMLButtonElement>();

  constructor(
    host: HTMLElement,
    chosen: Breed,
    onPick: (breed: Breed) => void,
    onStart: () => void,
  ) {
    this.root = document.createElement("div");
    this.root.className = "overlay picker ui-interactive";

    const top = document.createElement("div");
    top.className = "picker-title";
    const h = document.createElement("h1");
    h.textContent = t("Complicated Course 🐈‍⬛");
    const p = document.createElement("p");
    p.textContent = t(
      "It's dinner time! Run, jump and climb to your bowl, all the way over on the other side of the house.",
    );
    top.append(h, p);

    const bottom = document.createElement("div");
    bottom.className = "picker-panel";
    const ask = document.createElement("h2");
    ask.textContent = t("Which cat will you be?");
    const row = document.createElement("div");
    row.className = "picker-cats";
    for (const breed of BREEDS) {
      const button = document.createElement("button");
      button.className = "cat-card ui-interactive";
      button.innerHTML = portrait(breed);
      const name = document.createElement("span");
      name.textContent = t(breed.name);
      button.append(name);
      button.addEventListener("click", () => {
        this.mark(breed);
        onPick(breed);
      });
      this.buttons.set(breed, button);
      row.append(button);
    }
    const go = document.createElement("button");
    go.className = "big-button ui-interactive";
    go.textContent = t("Let's go!");
    go.addEventListener("click", onStart);
    bottom.append(ask, row, go);

    this.root.append(top, bottom);
    host.appendChild(this.root);
    this.mark(chosen);
  }

  show(): void {
    this.root.classList.remove("hidden");
  }

  hide(): void {
    this.root.classList.add("hidden");
  }

  private mark(chosen: Breed): void {
    for (const [breed, button] of this.buttons) {
      button.setAttribute("aria-pressed", String(breed === chosen));
    }
  }
}

const css = (colour: number): string =>
  `#${colour.toString(16).padStart(6, "0")}`;

/** A small drawn face in the same colours as the coat. */
function portrait(b: Breed): string {
  const [side, mark, pale] = [b.side, b.mark, b.pale].map(css);
  const dark = b.pattern === "points" || b.pattern === "mitted";
  const outer = dark ? mark : side;
  const ear =
    b.id === "tiger"
      ? `<circle cx="24" cy="25" r="13" fill="${mark}"/><circle cx="76" cy="25" r="13" fill="${mark}"/>
         <circle cx="25" cy="27" r="7.5" fill="${css(b.ear)}"/><circle cx="75" cy="27" r="7.5" fill="${css(b.ear)}"/>`
      : `<path d="M14 46 19 8 47 27Z M86 46 81 8 53 27Z" fill="${outer}" stroke="${outer}" stroke-width="4" stroke-linejoin="round"/>
         <path d="M21 34 23 17 36 27Z M79 34 77 17 64 27Z" fill="${css(b.ear)}"/>`;
  const stripes =
    b.pattern === "tiger"
      ? `<path d="M50 21v15M40 23l2 11M60 23l-2 11M12 52l13 3M12 64l13-1M88 52l-13 3M88 64l-13-1" stroke="${mark}" stroke-width="4.5" stroke-linecap="round" fill="none"/>`
      : b.pattern === "swirled"
        ? `<path d="M50 22v13M40 24l2 10M60 24l-2 10M13 53l12 3M87 53l-12 3" stroke="${mark}" stroke-width="5" stroke-linecap="round" fill="none" opacity=".42"/>`
        : "";
  const mask =
    b.pattern === "points"
      ? `<ellipse cx="50" cy="62" rx="27" ry="25" fill="${mark}"/>`
      : b.pattern === "mitted"
        ? `<path d="M50 26C20 28 16 52 24 66L50 36 76 66C84 52 80 28 50 26Z" fill="${mark}" opacity=".75"/>`
        : "";
  const muzzle =
    b.pattern === "points" || b.id === "black"
      ? ""
      : `<ellipse cx="50" cy="72" rx="19" ry="13" fill="${pale}"/>`;
  const eye = (x: number): string =>
    `<ellipse cx="${x}" cy="53" rx="9" ry="9.5" fill="${b.eyes[1]}"/><ellipse cx="${x}" cy="53" rx="4" ry="7" fill="#0b0705"/><circle cx="${x - 2.5}" cy="49.5" r="2.4" fill="#fff"/>`;
  const line =
    b.id === "black" || b.id === "siamese" ? "#8a7a78" : css(b.mouth);
  return `<svg viewBox="0 0 100 92" aria-hidden="true">
    ${ear}<ellipse cx="50" cy="54" rx="40" ry="33" fill="${side}"/>
    ${mask}${stripes}${muzzle}${eye(33)}${eye(67)}
    <path d="M45 65h10l-5 6Z" fill="${css(b.nose)}" stroke="${line}" stroke-width="1"/>
    <path d="M50 71v3q-5 6-10 2M50 74q5 6 10 2" fill="none" stroke="${line}" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}
