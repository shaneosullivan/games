import {t} from "../core/words";

// Letters to tap, for when the iPad's own do not come. In a game opened from
// the home screen a box can be tapped, and have the line blinking in it, and
// no keyboard ever come up: that is a fault of the iPad's, which comes and goes
// (bugs.webkit.org/show_bug.cgi?id=279904), and nothing that a page can do
// makes it come. So when a box has been tapped and there is still no keyboard a
// moment later, these come up under it instead.

/** How long the real one is given, in milliseconds. It takes about a third of
 *  a second, and more than that with the whole town being drawn behind it. */
const PATIENCE = 1200;
/** It takes at least this much of the page, in pixels. Less is only the strip
 *  that an iPad shows with a keyboard plugged into it. */
const LEAST = 80;

const ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];

const CSS = `
.k-keys { display: grid; gap: 6px; margin: 0 -10px 16px; padding: 8px 6px;
  border-radius: 16px; background: #d5dfe9; touch-action: none;
  user-select: none; -webkit-user-select: none; }
.k-keys[hidden] { display: none !important; }
.k-keys div { display: flex; justify-content: center; gap: 4px; }
.k-keys div button { flex: 0 1 10%; min-width: 0; min-height: 48px; padding: 0;
  border-radius: 9px; background: #fff; color: #1d2b3a; touch-action: none;
  font: 600 20px/1 system-ui, sans-serif;
  box-shadow: 0 1px 0 rgba(0,20,40,0.3); }
.k-keys div button:active { background: #b9d4f3; }
.k-keys div button.wide { flex: 1 1 0; font-size: 17px; }
.k-party input.by-hand { border-color: #1f7ae0; }
`;

export interface Box {
  box: HTMLInputElement;
  /** What they come up underneath. */
  under: HTMLElement;
  /** The only letters it takes, if not all of them; and then no spaces. */
  only?: string;
}

/** Whether there is a keyboard over the page. An iPad says so nowhere but in
 *  how much of the page is left to be seen. */
function keyboardUp(): boolean {
  const seen = window.visualViewport;
  return !seen || seen.height * seen.scale < window.innerHeight - LEAST;
}

/** Only Apple's do this. An iPad says that it is a Mac, but no Mac can be
 *  touched. */
const mayFail = (): boolean =>
  /iPhone|iPad|iPod|Mac/.test(navigator.userAgent) &&
  navigator.maxTouchPoints > 1;

/** Watches over some boxes for typing in. What comes back puts the letters
 *  away. */
export function ownKeys(boxes: Array<Box>): () => void {
  if (!mayFail()) {
    return () => {};
  }
  const sheet = document.createElement("style");
  sheet.textContent = CSS;
  document.head.append(sheet);

  let waiting = 0;
  // Somebody has a keyboard plugged in, and wants none on the glass.
  let plugged = false;
  let up: {box: HTMLInputElement; keys: HTMLElement} | null = null;
  const hide = (): void => {
    if (up) {
      up.keys.hidden = true;
      up.box.classList.remove("by-hand");
      up = null;
    }
  };
  const away = (): void => {
    window.clearTimeout(waiting);
    hide();
  };

  for (const one of boxes) {
    const {box} = one;
    const keys = buildKeys(one, away);
    one.under.after(keys);
    // The tap, and not the focus: when it goes wrong there may be none.
    box.addEventListener("pointerup", () => {
      window.clearTimeout(waiting);
      if (up?.box === box || plugged) {
        return;
      }
      waiting = window.setTimeout(() => {
        hide();
        // The card may have been shut in the meantime, or its page changed.
        if (!keyboardUp() && box.checkVisibility({visibilityProperty: true})) {
          up = {box, keys};
          keys.hidden = false;
          box.classList.add("by-hand");
          keys.scrollIntoView({block: "nearest"});
        }
      }, PATIENCE);
    });
    // Those under another box go only now. The card is smaller without them, and
    // if they went as the finger was lifted the click would land beside it,
    // which shuts it.
    box.addEventListener("click", () => {
      if (up && up.box !== box) {
        hide();
      }
    });
    box.addEventListener("input", e => {
      // Typed some other way, with nothing on the glass to do it with.
      if (e.isTrusted && up) {
        plugged = !keyboardUp();
        away();
      }
    });
  }
  // The real one was only slow.
  window.visualViewport?.addEventListener("resize", () => {
    if (up && keyboardUp()) {
      away();
    }
  });
  return away;
}

function buildKeys({box, only}: Box, away: () => void): HTMLElement {
  const keys = document.createElement("div");
  keys.className = "k-keys";
  keys.hidden = true;
  /** Where the line is blinking, and how much is picked out; or the end, if it
   *  is not in there at all. */
  const at = (): [number, number] => {
    const end = box.value.length;
    return document.activeElement === box
      ? [box.selectionStart ?? end, box.selectionEnd ?? end]
      : [end, end];
  };
  const put = (words: string, from: number, to: number): void => {
    box.setRangeText(words, from, to, "end");
    box.dispatchEvent(new Event("input", {bubbles: true}));
  };
  const key = (words: string, press: () => void): HTMLButtonElement => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = words;
    // As it lands, and not once it is lifted: two thumbs going quickly are
    // often both down at once, and only the first of them makes a click.
    button.addEventListener("pointerdown", e => {
      // Or the box is no longer the one being typed in.
      e.preventDefault();
      press();
    });
    return button;
  };
  const type = (letter: string): void => {
    const {value, maxLength} = box;
    const [from, to] = at();
    if (maxLength >= 0 && value.length - (to - from) >= maxLength) {
      return;
    }
    // A capital to begin each word of a name, so there is no shift to find.
    const capital = only || from === 0 || value[from - 1] === " ";
    put(capital ? letter : letter.toLowerCase(), from, to);
  };
  const rubOut = key("⌫", () => {
    const [from, to] = at();
    // The whole of the last one: a smiley is two to a computer.
    const last = [...box.value.slice(0, from)].pop() ?? "";
    put("", from === to ? from - last.length : from, to);
  });
  rubOut.setAttribute("aria-label", t("Rub out"));
  rubOut.className = "wide";
  const rows = ROWS.map(letters => {
    const row = document.createElement("div");
    for (const letter of letters) {
      if (!only || only.includes(letter)) {
        row.append(key(letter, () => type(letter)));
      }
    }
    return row;
  });
  rows[2].append(rubOut);
  const last = document.createElement("div");
  if (!only) {
    const space = key(t("Space"), () => type(" "));
    space.className = "wide";
    last.append(space);
  }
  const hide = key(t("Hide the letters"), away);
  hide.className = "wide";
  last.append(hide);
  keys.append(...rows, last);
  return keys;
}
