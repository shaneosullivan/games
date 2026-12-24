import {ProgressBar} from "../../../shared/progressBar";
import {LIVES} from "../config";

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
  private readonly hearts = document.createElement("div");
  /** What it looks like inside a wall. */
  private readonly dark = document.createElement("div");
  private readonly night = document.createElement("div");
  private readonly webbed = document.createElement("div");
  private readonly noise = document.createElement("div");
  private readonly loud = document.createElement("i");
  private signLeft = 0;

  constructor(host: HTMLElement) {
    this.root.className = "hud";
    this.treats.className = "readout";
    this.root.append(this.bar.root, this.treats);
    this.sign.className = "sign hidden";
    this.hearts.className = "hearts hidden";
    for (let i = 0; i < LIVES; i++) {
      const heart = document.createElement("span");
      heart.textContent = "❤️";
      this.hearts.append(heart);
    }
    this.dark.className = "dark";
    this.setDark(0);
    // Behind the hearts and the stick, which do not go anywhere.
    this.night.className = "night";
    this.setNight(0);
    this.webbed.className = "webbed";
    this.setWebbed(0);
    host.prepend(this.night, this.webbed, this.dark);
    // Quiet at one end, and somebody awake at the other.
    this.noise.className = "noise hidden";
    this.noise.setAttribute("aria-label", "How much noise you are making");
    const track = document.createElement("div");
    track.append(this.loud);
    this.noise.append("😴", track, "😳");
    host.append(this.noise);
    host.append(this.root, this.sign, this.hearts);
  }

  setDark(share: number): void {
    this.dark.style.opacity = share.toFixed(2);
    this.dark.style.display = share > 0 ? "" : "none";
  }

  setNight(share: number): void {
    this.night.style.opacity = share.toFixed(2);
    this.night.style.display = share > 0 ? "" : "none";
  }

  /** Web in its eyes. */
  setWebbed(share: number): void {
    this.webbed.style.opacity = share.toFixed(2);
    this.webbed.style.display = share > 0 ? "" : "none";
  }

  /** From 0 to 1; or null where nobody is listening. */
  setNoise(level: number | null): void {
    this.noise.classList.toggle("hidden", level === null);
    if (level !== null) {
      this.loud.style.transform = `scaleX(${Math.min(1, level).toFixed(3)})`;
      this.noise.classList.toggle("much", level > 0.55);
    }
  }

  setVisible(visible: boolean): void {
    this.root.classList.toggle("hidden", !visible);
    this.hearts.classList.toggle("hidden", !visible);
    if (!visible) {
      this.sign.classList.add("hidden");
      this.noise.classList.add("hidden");
    }
  }

  set(
    along: number,
    got: number,
    total: number,
    mice: number,
    allMice: number,
  ): void {
    this.bar.set(along);
    const text = `🐟 ${got} / ${total}   🐭 ${mice} / ${allMice}`;
    if (this.treats.textContent !== text) {
      this.treats.textContent = text;
    }
  }

  /** The lost ones stay as gaps, so that you can count them. */
  setLives(lives: number): void {
    this.hearts.setAttribute("aria-label", `${lives} lives left`);
    [...this.hearts.children].forEach((heart, i) => {
      heart.classList.toggle("lost", i < LIVES - lives);
    });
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
