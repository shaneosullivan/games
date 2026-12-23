/**
 * The full-screen panels at the end of a go, however it ended. Each is a heading, a line of plain words and a single big button —
 * nothing to read past and nothing to get wrong.
 */
export class Overlay {
  readonly root: HTMLDivElement;

  constructor(
    host: HTMLElement,
    title: string,
    body: string,
    button: string,
    onPress: () => void,
    /** A smaller one under it. */
    other?: {label: string; onPress: () => void},
  ) {
    this.root = document.createElement("div");
    this.root.className = "overlay ui-interactive";

    const h = document.createElement("h1");
    h.textContent = title;
    const p = document.createElement("p");
    p.textContent = body;
    const b = document.createElement("button");
    b.className = "big-button ui-interactive";
    b.textContent = button;
    b.addEventListener("click", onPress);

    this.root.append(h, p, b);
    if (other) {
      const small = document.createElement("button");
      small.className = "small-button ui-interactive";
      small.textContent = other.label;
      small.addEventListener("click", other.onPress);
      this.root.append(small);
    }
    host.appendChild(this.root);
  }

  show(): void {
    this.root.classList.remove("hidden");
  }

  hide(): void {
    this.root.classList.add("hidden");
  }

  /** The finish card is written when the run ends, since what it says depends
   *  on how many treats the cat found. */
  setTitle(text: string): void {
    const h = this.root.querySelector("h1");
    if (h) {
      h.textContent = text;
    }
  }

  setBody(text: string): void {
    const p = this.root.querySelector("p");
    if (p) {
      p.textContent = text;
    }
  }
}
