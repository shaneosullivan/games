import {ProgressBar} from "../../../shared/progressBar";

/** How long a room's name stays up, in seconds. */
const SIGN_FOR = 4;

/** How far to dinner, how many treats, and the sign that comes up at each
 *  door. */
export class Hud {
  private readonly root = document.createElement("div");
  private readonly sign = document.createElement("div");
  private readonly treats = document.createElement("div");
  private readonly bar = new ProgressBar({
    label: "Dinner",
    width: 150,
    fillColour: "#f4913a",
    doneColour: "#6dbb63",
  });
  private signLeft = 0;

  constructor(host: HTMLElement) {
    this.root.className = "hud";
    this.treats.className = "readout";
    this.root.append(this.bar.root, this.treats);
    this.sign.className = "sign hidden";
    host.append(this.root, this.sign);
  }

  setVisible(visible: boolean): void {
    this.root.classList.toggle("hidden", !visible);
    if (!visible) {
      this.sign.classList.add("hidden");
    }
  }

  set(along: number, got: number, total: number): void {
    this.bar.set(along);
    const text = `🐟 ${got} / ${total}`;
    if (this.treats.textContent !== text) {
      this.treats.textContent = text;
    }
  }

  say(title: string, words: string): void {
    const b = document.createElement("b");
    b.textContent = title;
    const span = document.createElement("span");
    span.textContent = words;
    this.sign.replaceChildren(b, span);
    this.sign.classList.remove("hidden");
    this.signLeft = SIGN_FOR;
  }

  update(dt: number): void {
    if (this.signLeft > 0) {
      this.signLeft -= dt;
      if (this.signLeft <= 0) {
        this.sign.classList.add("hidden");
      }
    }
  }
}
