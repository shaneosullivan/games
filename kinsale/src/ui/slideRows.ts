// Something comes or goes in the middle of a card (ui/dialog.ts), and the rest
// of it moves over to make room instead of jumping there: a view transition.
// Where there are none, before iPadOS 18, it jumps.

const MOVING = "k-sliding";
/** Milliseconds. */
const LONG = 260;
const EASE = "cubic-bezier(0.3,0.9,0.3,1)";

const CSS = `
@media (prefers-reduced-motion: no-preference) {
  /* Only the card moves. The town goes on behind it, and is not faded into
     itself. */
  .${MOVING}::view-transition-old(root) { display: none; }
  .${MOVING}::view-transition-new(root) { animation: none; }
  .${MOVING}::view-transition-group(*) { animation-duration: ${LONG}ms;
    animation-timing-function: ${EASE}; }
  .${MOVING}::view-transition-old(*), .${MOVING}::view-transition-new(*) {
    animation-duration: ${LONG}ms; }
  /* The card is cut shorter or longer, and not squashed. The picture of it is
     only as long as it will be, so there has to be something under that. */
  .${MOVING}::view-transition-group(k-card) { overflow: clip;
    border-radius: 28px; background: #f7fafd;
    box-shadow: 0 18px 60px rgba(0,20,40,0.45); }
  /* Its own shadow is in the picture, and would fall on what is under it. */
  .${MOVING} [style*="k-card"] { box-shadow: none !important; }
  .${MOVING}::view-transition-new(k-card) { height: auto; animation: none; }
  .${MOVING}::view-transition-old(k-card) { display: none; }
  /* What comes or goes keeps to what it is under, which is on the move. */
  .${MOVING}::view-transition-old(*):only-child {
    animation: k-slide-off ${LONG}ms ${EASE} both; }
  .${MOVING}::view-transition-new(*):only-child {
    animation: k-slide-on ${LONG}ms ${EASE} both; }
}
/* And is covered and uncovered by what is below it, as fast as that moves, or
   it would hang out of the bottom of the card. Both ends have to say how much
   is cut off: from nothing said, it goes all at once. */
@keyframes k-slide-off { from { clip-path: inset(0 0 0 0); }
  to { clip-path: inset(0 0 100% 0);
    transform: translateY(var(--k-shift, 0)); } }
@keyframes k-slide-on { from { clip-path: inset(0 0 100% 0);
    transform: translateY(calc(-1 * var(--k-shift, 0px))); }
  to { clip-path: inset(0 0 0 0); } }
`;

let styled = false;
/** The one that is going on, and what comes or goes in it. */
let now: {what: HTMLElement; moving: ViewTransition} | null = null;
let going = 0;
let count = 0;
const called = new Set<HTMLElement>();
/** What each row is called, which has to be the same before and after. */
const names = new WeakMap<HTMLElement, string>();

/** The parts of a card that go up and down whole: whatever is beside what comes
 *  or goes, and beside what that is in, all the way out to the card. */
function rowsOf(card: HTMLElement, what: HTMLElement): Array<HTMLElement> {
  const rows = [what];
  for (let at = what; at !== card && at.parentElement; at = at.parentElement) {
    for (const one of at.parentElement.children) {
      if (one !== at && one instanceof HTMLElement) {
        rows.push(one);
      }
    }
  }
  return rows;
}

/** While it moves there is only a picture of the card, and a tap goes through
 *  that to the bare page. Somebody typing quickly would lose a letter. */
function tapped(e: PointerEvent): void {
  if (!now || e.target !== document.documentElement) {
    return;
  }
  // Nor is it for the stick, which takes any that are on nothing.
  e.stopPropagation();
  const {clientX: x, clientY: y} = e;
  const button = [...now.what.querySelectorAll("button")].find(one => {
    const {left, right, top, bottom} = one.getBoundingClientRect();
    return x >= left && x < right && y >= top && y < bottom;
  });
  // Everything is where it will be already, but for the picture of it. Once
  // that has gone the click finds its own way.
  now.moving.skipTransition();
  button?.dispatchEvent(new PointerEvent("pointerdown", {cancelable: true}));
}

/** Makes a change to a card in which `what` comes or goes. */
export function slideRows(what: HTMLElement, change: () => void): void {
  const card = what.closest<HTMLElement>("[role=dialog]");
  if (
    !card?.checkVisibility({visibilityProperty: true}) ||
    !("startViewTransition" in document) ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    change();
    return;
  }
  if (!styled) {
    styled = true;
    const sheet = document.createElement("style");
    sheet.textContent = CSS;
    document.head.append(sheet);
    window.addEventListener("pointerdown", tapped, true);
  }
  const rows = rowsOf(card, what);
  const call = (): void => {
    card.style.setProperty("view-transition-name", "k-card");
    called.add(card);
    const scrolls = card.lastElementChild!;
    for (const row of rows) {
      called.add(row);
      const within = scrolls.contains(row) && row !== scrolls ? scrolls : card;
      const edge = within.getBoundingClientRect();
      const {top, bottom, height} = row.getBoundingClientRect();
      // One that is partly scrolled out of sight would be drawn whole, and hang
      // out of the card. It stays in the picture of that.
      const whole = height > 0 && top >= edge.top && bottom <= edge.bottom;
      if (whole && !names.has(row)) {
        names.set(row, `k-row-${++count}`);
      }
      row.style.setProperty(
        "view-transition-name",
        whole ? names.get(row)! : "none",
      );
    }
  };
  const page = document.documentElement;
  // The one above it that can be seen.
  let above = what.previousElementSibling;
  while (above && !above.getClientRects().length) {
    above = above.previousElementSibling;
  }
  const high = (): number => above?.getBoundingClientRect().top ?? 0;
  const was = high();
  going++;
  page.classList.add(MOVING);
  call();
  const moving = document.startViewTransition(() => {
    change();
    call();
    page.style.setProperty("--k-shift", `${high() - was}px`);
  });
  now = {what, moving};
  // One that is cut short by the next says so here, and nothing is wrong.
  moving.ready.catch(() => {});
  void moving.finished
    .catch(() => {})
    .then(() => {
      // Not while another has begun, which needs them.
      if (--going === 0) {
        now = null;
        page.classList.remove(MOVING);
        for (const one of called) {
          one.style.removeProperty("view-transition-name");
        }
        called.clear();
      }
    });
}
