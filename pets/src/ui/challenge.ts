import {another, type Challenge, today} from "../challenges";
import {DYES} from "../config";
import {css, GLYPH} from "./icons";
import {button} from "./panel";

interface ChallengeEvents {
  /** Something was tapped. */
  tap: () => void;
  /** They are going to do it. */
  taken: () => void;
}

const dots = ({dyes}: Challenge): string =>
  dyes
    .map(id => DYES.find(d => d.id === id)!)
    .map(
      ({name, hex}) => `<i title="${name}" style="background:${css(hex)}"></i>`,
    )
    .join("");

/** The challenge of the day, and the star that opens it. Once it is taken on,
 *  the star turns into a picture of it, as a reminder that is never in front
 *  of the dog. */
export class ChallengeCard {
  readonly root = document.createElement("div");
  readonly star: HTMLButtonElement;
  private now = today();
  private readonly daily = this.now;

  constructor(private readonly on: ChallengeEvents) {
    this.root.className = "challenge hidden";
    this.star = button("round star", "Challenge of the day", GLYPH.star, () => {
      on.tap();
      this.root.classList.remove("hidden");
      this.show();
    });
  }

  private show(): void {
    const {now, on} = this;
    const box = document.createElement("div");
    box.className = "note";
    const made = now.kind === "creature";
    box.innerHTML = `<h2>${now === this.daily ? "Challenge of the day" : "Your challenge"}</h2>
      ${made ? `<b class="face">${now.face}</b>` : ""}
      <p class="what">${made ? `Make your dog into ${now.name}!` : now.name}</p>
      <div class="dots ${made ? "" : "huge"}">${dots(now)}</div>
      <p>${now.hint}</p>`;
    const row = document.createElement("div");
    row.className = "row";
    const roll = (label: string, kind: Challenge["kind"]): HTMLButtonElement =>
      button("big quiet", label, label, () => {
        on.tap();
        this.now = another(kind, now);
        this.show();
      });
    row.append(
      roll("New creature", "creature"),
      roll("New colours", "colours"),
      button("big", "Let's do it!", "Let's do it!", () => {
        this.star.innerHTML = made
          ? `<b class="face">${now.face}</b>`
          : `<span class="dots">${dots({...now, dyes: now.dyes.slice(0, 4)})}</span>`;
        this.root.classList.add("hidden");
        on.taken();
      }),
    );
    box.append(
      row,
      button("round shut", "Close", GLYPH.shut, () => {
        on.tap();
        this.root.classList.add("hidden");
      }),
    );
    this.root.replaceChildren(box);
  }
}
