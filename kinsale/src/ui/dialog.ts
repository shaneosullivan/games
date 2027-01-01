import {t} from "../core/words";

// A card in the middle of the screen with a name along the top, a button that
// says Done, and room for something to scroll: who is to be thanked, and what
// is on a plaque.

const CSS = `
/* Over the settings button too, which is put on the glass after it. */
.k-thanking { position: absolute; left: 0; right: 0; z-index: 1;
  /* Less than all of it with a keyboard up: see ui/tours.ts. */
  top: var(--from, 0px); height: var(--shown, 100%); box-sizing: border-box;
  display: grid;
  place-items: center; grid-template-rows: minmax(0, 1fr); overflow: hidden;
  padding: calc(env(safe-area-inset-top) + 12px) 12px
    max(12px, env(safe-area-inset-bottom));
  font: 600 17px/1.1 system-ui, -apple-system, sans-serif; color: #1d2b3a;
  background: rgba(8,28,50,0.45); touch-action: none;
  transition: opacity 200ms, visibility 0s; }
.k-thanking > div { box-sizing: border-box; width: min(420px, 100%);
  max-height: 100%; display: flex; flex-direction: column; overflow: hidden;
  border-radius: 28px; background: #f7fafd;
  box-shadow: 0 18px 60px rgba(0,20,40,0.45);
  transition: transform 420ms cubic-bezier(0.34,1.4,0.5,1); }
/* Shut, it is shrunk to nothing on the hands: --dx and --dy are the way there
   from the middle of the screen. */
.k-thanking.shut { opacity: 0; visibility: hidden; pointer-events: none;
  transition: opacity 200ms, visibility 0s 220ms; }
.k-thanking.shut > div {
  transform: translate(var(--dx, 0), var(--dy, 0)) scale(0.08);
  transition: transform 220ms ease-in; }
.k-thanking header { display: flex; align-items: center; gap: 10px;
  padding: 14px 16px 12px 22px; flex: none; }
.k-thanking h2 { margin: 0; flex: 1; font-size: 24px; }
.k-thanking button { font: inherit; color: #fff; background: #1f7ae0;
  border: 0; border-radius: 999px; min-height: 48px; padding: 0 20px;
  touch-action: none; -webkit-tap-highlight-color: transparent; }
.k-thanking button:active { background: #155fb3; }
@media (prefers-reduced-motion: reduce) {
  .k-thanking, .k-thanking > div { transition: none !important; }
}
`;

export interface Dialog {
  card: HTMLElement;
  title(words: string): void;
  body: HTMLElement;
  /** Opens or shuts it; and out of what, if it is a button that opens it. */
  show(open: boolean, from?: HTMLElement): void;
  /** The button in the corner. */
  done: HTMLButtonElement;
  readonly open: boolean;
}

let styled = false;

/** `shut` is told when it is put away by hand: with the button, or with a tap
 *  beside it. It stays where it is if that says false. */
export function buildDialog(
  host: HTMLElement,
  kind: string,
  shut: (withButton: boolean) => boolean | void = () => {},
): Dialog {
  if (!styled) {
    styled = true;
    const sheet = document.createElement("style");
    sheet.textContent = CSS;
    document.head.append(sheet);
  }
  const back = document.createElement("div");
  back.className = "k-thanking shut ui-interactive";
  const card = document.createElement("div");
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  const header = document.createElement("header");
  const heading = document.createElement("h2");
  const done = document.createElement("button");
  done.type = "button";
  done.textContent = t("Done");
  header.append(heading, done);
  const body = document.createElement("div");
  body.className = kind;
  card.append(header, body);
  back.append(card);

  let out: HTMLElement | undefined;
  const show = (open: boolean, from = out): void => {
    out = from;
    if (out) {
      // Measured each time, as buttons move when a phone is turned round.
      const {left, top, width, height} = out.getBoundingClientRect();
      const all = host.getBoundingClientRect();
      const dx = left + width / 2 - all.left - all.width / 2;
      const dy = top + height / 2 - all.top - all.height / 2;
      back.style.setProperty("--dx", `${dx}px`);
      back.style.setProperty("--dy", `${dy}px`);
    }
    if (open) {
      body.scrollTop = 0;
      // So that it sets off from there, and not from where it last was.
      void card.offsetWidth;
    }
    const typing = document.activeElement;
    if (!open && typing instanceof HTMLElement && back.contains(typing)) {
      typing.blur();
    }
    back.classList.toggle("shut", !open);
  };
  const isOpen = (): boolean => !back.classList.contains("shut");
  const away = (withButton: boolean): void => {
    if (isOpen() && shut(withButton) !== false) {
      show(false);
    }
  };
  done.addEventListener("click", () => away(true));
  // With the keyboard up, a tap beside it only puts that away. It is gone from
  // the box by the time there is a click.
  let typed = false;
  back.addEventListener("pointerdown", () => {
    typed = document.activeElement?.matches("input, textarea, select") ?? false;
  });
  back.addEventListener("click", e => {
    if (e.target === back && !typed) {
      away(false);
    }
  });
  // Letters are for what is being typed, and not for walking about with.
  back.addEventListener("keydown", e => {
    if (e.key !== "Escape") {
      e.stopPropagation();
    }
  });
  // It is this that is being pushed about, and not the town behind it.
  for (const kind of ["pointerdown", "wheel"]) {
    back.addEventListener(kind, e => e.stopPropagation(), {passive: true});
  }
  window.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      away(false);
    }
  });
  host.append(back);
  return {
    card,
    title: words => {
      heading.textContent = words;
      card.setAttribute("aria-label", words);
    },
    body,
    show,
    done,
    get open() {
      return isOpen();
    },
  };
}
