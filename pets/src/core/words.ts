import {KOREAN} from "./korean";

/**
 * All the writing, in English or in Korean.
 *
 * English is what the code says, and is what the Korean is looked up by. What
 * is on the screen remembers its English, so that everything can be changed
 * over at once without the dog being lost.
 */
export type Language = "en" | "ko";

const KEPT = "chofter.language";

function kept(): Language {
  let was: string | null = null;
  try {
    was = localStorage.getItem(KEPT);
  } catch {
    // Not allowed to keep anything. It is asked for afresh each time.
  }
  // Until somebody chooses, it is whatever the tablet itself is in.
  return (was ?? navigator.language).startsWith("ko") ? "ko" : "en";
}

let language = kept();
document.documentElement.lang = language;

const changed: Array<() => void> = [];

const look = (english: string): string =>
  language === "ko" ? (KOREAN[english] ?? english) : english;

/** The words for something. A `{}` in them is where `of` goes. */
export const t = (english: string, of = ""): string =>
  look(english).replace("{}", look(of));

/** Writes on something. */
export function write(el: HTMLElement, english: string, of = ""): void {
  el.dataset.words = english;
  el.dataset.of = of;
  el.textContent = t(english, of);
}

/** What something is called, for whoever is having the screen read to them. */
export function name(el: HTMLElement, english: string, of = ""): void {
  el.dataset.name = english;
  el.dataset.nameOf = of;
  el.setAttribute("aria-label", t(english, of));
}

/** The same as `write`, for where a piece is being made out of HTML. */
export const written = (tag: string, english: string, of = ""): string =>
  `<${tag} data-words="${english}" data-of="${of}">${t(english, of)}</${tag}>`;

/** Does something now, and again whenever the language is changed. */
export function always(does: () => void): void {
  does();
  changed.push(does);
}

function change(to: Language): void {
  if (to === language) {
    return;
  }
  language = to;
  document.documentElement.lang = to;
  for (const el of document.querySelectorAll<HTMLElement>("[data-words]")) {
    write(el, el.dataset.words!, el.dataset.of);
  }
  for (const el of document.querySelectorAll<HTMLElement>("[data-name]")) {
    name(el, el.dataset.name!, el.dataset.nameOf);
  }
  changed.forEach(does => does());
}

// A shared dog is shown in a page of its own inside this one, with a button of
// its own. Whichever is pressed, the other hears of it here.
window.addEventListener("storage", event => {
  if (event.key === KEPT) {
    change(kept());
  }
});

/** The button that changes it. It is written in the other language, since
 *  whoever wants that one may not be able to read this one. */
export function languageButton(pressed: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.className = "round language";
  always(() => {
    const korean = language === "ko";
    b.textContent = korean ? "ABC" : "한글";
    b.lang = korean ? "en" : "ko";
    b.setAttribute("aria-label", korean ? "In English" : "한국어로 보기");
  });
  b.addEventListener("click", () => {
    const to = language === "ko" ? "en" : "ko";
    try {
      localStorage.setItem(KEPT, to);
    } catch {
      // It still changes, for as long as the page is open.
    }
    change(to);
    pressed();
  });
  return b;
}
