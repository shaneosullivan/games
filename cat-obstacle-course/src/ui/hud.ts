import {t} from "../core/words";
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
    label: t("Dinner"),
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
    this.noise.setAttribute("aria-label", t("How much noise you are making"));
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

  /** In the maze, what is left to eat matters more than what was caught on the
   *  way there. */
  setMaze(left: number, score: number): void {
    const text = `🍪 ${t("{} left", left)}   ⭐ ${score}`;
    if (this.treats.textContent !== text) {
      this.treats.textContent = text;
    }
  }

  /** Signs go at the bottom where the top of the screen is what to watch. */
  setLow(low: boolean): void {
    this.sign.classList.toggle("low", low);
  }

  /** A number, floating up from where it was won: 0 to 1 across the screen
   *  and down it. */
  pop(text: string, x: number, y: number): void {
    const it = document.createElement("div");
    it.className = "pop";
    it.textContent = text;
    it.style.left = `${(x * 100).toFixed(1)}%`;
    it.style.top = `${(y * 100).toFixed(1)}%`;
    it.addEventListener("animationend", () => it.remove());
    this.root.parentElement?.append(it);
  }

  /** The lost ones stay as gaps, so that you can count them. */
  setLives(lives: number): void {
    this.hearts.setAttribute("aria-label", t("{} lives left", lives));
    [...this.hearts.children].forEach((heart, i) => {
      heart.classList.toggle("lost", i < LIVES - lives);
    });
  }

  /** Both in English: this is where they are put into Korean. */
  say(title: string, words: string): void {
    const b = document.createElement("b");
    b.textContent = t(title);
    const span = document.createElement("span");
    span.textContent = t(words);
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
