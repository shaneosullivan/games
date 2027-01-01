import {t} from "../core/words";
import {slideRows} from "./slideRows";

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
const DIGITS = "1234567890";
const MARKS = ",.'!?-";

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
.k-keys div button.on { background: #1f7ae0; color: #fff; }
.k-keys.small .letter { text-transform: lowercase; }
.k-thanking .by-hand { border-color: #1f7ae0; }
`;

type Typed = HTMLInputElement | HTMLTextAreaElement;

export interface Box {
  box: Typed;
  /** What they come up underneath. */
  under: HTMLElement;
  /** The only letters it takes, if not all of them; and then no spaces. */
  only?: string;
  /** For a number, and nothing else. */
  digits?: boolean;
  /** For things to be read, and not only a name: with numbers, commas and
   *  capitals to be had as well. */
  prose?: boolean;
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

let styled = false;
let waiting = 0;
// Somebody has a keyboard plugged in, and wants none on the glass.
let plugged = false;
/** The ones that are up. There are never two lots at once. */
let up: {box: Typed; keys: HTMLElement} | null = null;

/** Puts these up, in place of any others; or none. */
function change(next: typeof up): void {
  const was = up;
  up = next;
  if (was) {
    was.keys.hidden = true;
    was.box.classList.remove("by-hand");
  }
  if (next) {
    next.keys.hidden = false;
    next.box.classList.add("by-hand");
    next.keys.scrollIntoView({block: "nearest"});
  }
}

/** And has the rest of the card move over for them. */
function slide(next: typeof up): void {
  const keys = (next ?? up)?.keys;
  if (keys) {
    slideRows(keys, () => change(next));
  }
}

/** At once, as the card is going too, or is moving for another reason. */
function away(): void {
  window.clearTimeout(waiting);
  change(null);
}

/** Only once, however often a card with boxes in it is made afresh. */
function begin(): void {
  if (styled) {
    return;
  }
  styled = true;
  const sheet = document.createElement("style");
  sheet.textContent = CSS;
  document.head.append(sheet);
  // The real one was only slow.
  window.visualViewport?.addEventListener("resize", () => {
    if (up && keyboardUp()) {
      away();
    }
  });
}

/** Watches over some boxes for typing in, which are in their places already.
 *  What comes back puts the letters away. */
export function ownKeys(boxes: Array<Box>): () => void {
  if (!mayFail()) {
    return () => {};
  }
  begin();
  for (const one of boxes) {
    const {box} = one;
    const keys = buildKeys(one);
    one.under.after(keys);
    // The tap, and not the focus: when it goes wrong there may be none.
    box.addEventListener("pointerup", () => {
      window.clearTimeout(waiting);
      if (up?.box === box || plugged) {
        return;
      }
      waiting = window.setTimeout(() => {
        // The card may have been shut in the meantime, or its page changed.
        if (!keyboardUp() && box.checkVisibility({visibilityProperty: true})) {
          slide({box, keys});
        } else {
          change(null);
        }
      }, PATIENCE);
    });
    // Those under another box go only now. The card is smaller without them, and
    // if they went as the finger was lifted the click would land beside it,
    // which shuts it.
    box.addEventListener("click", () => {
      if (up && up.box !== box) {
        slide(null);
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
  return away;
}

function buildKeys({box, only, digits, prose}: Box): HTMLElement {
  const keys = document.createElement("div");
  keys.className = "k-keys";
  keys.hidden = true;
  const long = box instanceof HTMLTextAreaElement;
  /** Where the line is blinking, and how much is picked out; or the end, if it
   *  is not in there at all. */
  const at = (): [number, number] => {
    const end = box.value.length;
    return document.activeElement === box
      ? [box.selectionStart ?? end, box.selectionEnd ?? end]
      : [end, end];
  };
  const put = (words: string, from: number, to: number): void => {
    const last = to === box.value.length;
    box.setRangeText(words, from, to, "end");
    // It does not follow what is written by itself, as it would for a keyboard.
    if (last) {
      box.scrollTop = box.scrollHeight;
      box.scrollLeft = box.scrollWidth;
    }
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
  const named = (
    sign: string,
    name: string,
    press: () => void,
  ): HTMLElement => {
    const button = key(sign, press);
    button.setAttribute("aria-label", name);
    button.className = "wide";
    return button;
  };
  const type = (sign: string): void => {
    const {value, maxLength} = box;
    const [from, to] = at();
    if (maxLength < 0 || value.length - (to - from) < maxLength) {
      put(sign, from, to);
    }
  };
  // Capitals come by themselves, at the beginning of each word of a name or of
  // each sentence of a note. The arrow is for when that is wrong.
  let other = false;
  const capital = (): boolean => {
    const before = box.value.slice(0, at()[0]);
    const begins = long ? /(^|[.!?]\s+|\n)$/ : /(^|\s)$/;
    return Boolean(only) || begins.test(before) !== other;
  };
  const row = (...those: Array<HTMLElement>): HTMLElement => {
    const line = document.createElement("div");
    line.append(...those);
    return line;
  };
  const each = (signs: string): Array<HTMLElement> =>
    [...signs].map(sign => key(sign, () => type(sign)));
  const letters = (signs: string): Array<HTMLElement> =>
    [...signs]
      .filter(letter => !only || only.includes(letter))
      .map(letter => {
        const button = key(letter, () => {
          const sign = capital() ? letter : letter.toLowerCase();
          other = false;
          type(sign);
        });
        button.className = "letter";
        return button;
      });

  const rubOut = named("⌫", t("Rub out"), () => {
    const [from, to] = at();
    // The whole of the last one: a smiley is two to a computer.
    const last = [...box.value.slice(0, from)].pop() ?? "";
    put("", from === to ? from - last.length : from, to);
  });
  const hideThem = key(
    t(digits ? "Hide the numbers" : "Hide the letters"),
    () => slide(null),
  );
  hideThem.className = "wide";
  if (digits) {
    keys.append(row(...each(DIGITS)), row(rubOut, hideThem));
    return keys;
  }
  const space = key(t("Space"), () => type(" "));
  space.className = "wide";
  const [top, middle, bottom] = ROWS.map(letters);
  if (!prose) {
    keys.append(
      row(...top),
      row(...middle),
      row(...bottom, rubOut),
      row(...(only ? [] : [space]), hideThem),
    );
    return keys;
  }

  const shift = named("⇧", t("Capital letter"), () => {
    other = !other;
    show();
  });
  /** What is on them is what would be written. */
  const show = (): void => {
    const big = capital();
    keys.classList.toggle("small", !big);
    shift.classList.toggle("on", big);
  };
  box.addEventListener("input", show);
  // The line may have been put somewhere else in it.
  box.addEventListener("click", show);
  show();
  const newLine = named("↵", t("New line"), () => type("\n"));
  keys.append(
    row(...each(DIGITS)),
    row(...top),
    row(...middle),
    row(shift, ...bottom, rubOut),
    row(...each(MARKS), space, ...(long ? [newLine] : [])),
    row(hideThem),
  );
  return keys;
}
