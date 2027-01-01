import {tapAnyway} from "../../../shared/tapAnyway";
import {t} from "../core/words";
import type {Party} from "../together/party";
import {askingLooks} from "./asking";

// Who wants to come in, for the host to say. It can be anybody who has the code,
// from anywhere, so it asks whether they are known. It is over everything else,
// the card with the code on it included, as that is what a host is most often
// looking at just then; and it is there indoors too.

export interface Knocking {
  /** Every frame. */
  update(): void;
}

export function buildKnocking(host: HTMLElement, party: Party): Knocking {
  askingLooks();
  const root = document.createElement("div");
  root.className = "k-asking k-knocking ui-interactive";
  // The salon is a page of its own, laid over all of this at 60.
  root.style.zIndex = "61";
  root.setAttribute("role", "alertdialog");
  root.hidden = true;
  root.addEventListener("pointerdown", e => e.stopPropagation());
  const says = document.createElement("p");
  const who = document.createElement("span");
  const less = document.createElement("small");
  less.textContent = t("Only let in somebody you know.");
  says.append(who, less);
  const row = document.createElement("div");
  root.append(says, row);
  host.append(root);

  let now = "";
  for (const [words, yes] of [
    ["Let them in", true],
    ["No", false],
  ] as const) {
    const one = document.createElement("button");
    one.type = "button";
    one.className = yes ? "" : "no";
    one.textContent = t(words);
    one.addEventListener("click", () => party.answer(now, yes));
    tapAnyway(one);
    row.append(one);
  }

  return {
    update() {
      const first = party.knocks[0];
      const from = first?.from ?? "";
      if (from === now) {
        return;
      }
      now = from;
      root.hidden = !first;
      if (first) {
        who.textContent = `🚪 ${t("{} wants to play with you!", first.name)}`;
      }
    },
  };
}
