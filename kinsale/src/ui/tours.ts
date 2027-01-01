import * as THREE from "three";
import {CLOCK, TOURS} from "../config";
import type {FlyCamera} from "../core/flyCamera";
import {spotIn} from "../core/placeLink";
import {
  Tour,
  TourPlace,
  clockOf,
  dateOf,
  eyesOf,
  fetchTour,
  keepAuthor,
  keepTour,
  keptAuthor,
  keptTour,
  madeTours,
  newTour,
  rememberTour,
  sendTour,
  spotOf,
  stillAt,
  tourIn,
  tourLink,
  whenOf,
} from "../core/tours";
import {t} from "../core/words";
import {type Moment, sunTimes} from "../render/solar";
import {keptLanguage} from "../../../shared/words";
import {Scrolls} from "../play/scrolls";
import {buildDialog} from "./dialog";
import {ownKeys} from "./ownKeys";
import {copyText} from "./sharing";
import {tapAnyway} from "../../../shared/tapAnyway";

// Tours, both ways round. Whoever makes one goes about the town and leaves a
// note wherever there is something to say, and at the end is given a short link.
// Whoever opens that is flown from one of the places to the next, and finds the
// notes hanging in the air there as scrolls.
//
// There are two buttons on the glass for either: one for the place they are at,
// and one for all of it.

const CSS = `
.kt-tour { position: absolute; left: 50%; transform: translateX(-50%);
  /* Clear of whose map it is, which has to be seen. */
  bottom: calc(max(6px, env(safe-area-inset-bottom)) + 20px);
  display: flex; gap: 10px;
  align-items: center; max-width: 440px;
  font: 700 18px/1.15 system-ui, -apple-system, sans-serif; }
.kt-tour[hidden], .kt-tour button[hidden] { display: none; }
.kt-tour button { font: inherit; color: #fff; border: 0; border-radius: 999px;
  min-height: 56px; padding: 0 20px; display: flex; align-items: center;
  justify-content: center; gap: 8px; touch-action: none; white-space: nowrap;
  box-shadow: 0 6px 24px rgba(0,20,40,0.35);
  -webkit-tap-highlight-color: transparent; }
.kt-tour svg { flex: none; }
.kt-tour .kt-go { background: #1f7ae0; }
.kt-tour .kt-go:active { background: #155fb3; }
.kt-tour .kt-all { background: rgba(20,40,60,0.72); min-width: 0; }
.kt-tour .kt-all:active { background: rgba(20,40,60,0.95); }
.kt-tour .kt-all span { overflow: hidden; text-overflow: ellipsis;
  max-width: 190px; }
.kt-tour .kt-all div { display: grid; gap: 3px; min-width: 0;
  text-align: left; }
.kt-tour small { font-size: 14px; opacity: 0.85; }
.kt-tour .kt-on { color: #ffe08a; opacity: 1; }
/* No room between the two thumbs on a phone: up over the left one. */
@media (max-width: 640px) {
  .kt-tour { flex-direction: column; align-items: flex-start; gap: 8px;
    left: max(12px, env(safe-area-inset-left)); transform: none;
    bottom: calc(max(24px, env(safe-area-inset-bottom)) + 152px);
    font-size: 16px; }
  .kt-tour button { min-height: 48px; padding: 0 16px; }
  .kt-tour .kt-all span { max-width: 104px; }
}
.k-choosing ~ .kt-tour { visibility: hidden; }

.kt-sheet { min-height: 0; padding: 2px 22px 22px; overflow: hidden auto;
  touch-action: pan-y; overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch; font-size: 18px; font-weight: 500;
  line-height: 1.45; }
.k-thanking > div.kt-wide { width: min(560px, 100%); }
.kt-sheet p { margin: 0 0 14px; }
.kt-sheet label { display: block; margin: 0 0 14px; font-size: 16px;
  font-weight: 700; }
.kt-sheet label small, .kt-sheet .kt-small { font-size: 15px; font-weight: 500;
  color: #4c6074; }
.kt-sheet fieldset { margin: 0 0 16px; padding: 0; border: 0; min-width: 0; }
.kt-sheet legend { padding: 0; font-size: 16px; font-weight: 700; }
.kt-sheet fieldset p { margin: 2px 0 4px; }
.kt-date { display: flex; gap: 8px; margin-bottom: 8px; align-items: end; }
.kt-sheet .kt-date > * { flex: 1 1 0; min-width: 0; }
.kt-sheet .kt-date select { flex-grow: 1.7; }
.kt-sheet .kt-date button { flex: none; min-height: 53px; }
.kt-sheet .kt-times { flex-wrap: nowrap; gap: 6px; }
.kt-sheet .kt-times button { padding: 0 4px; min-height: 46px; font-size: 16px; }
.kt-note .kt-date-line { font-weight: 800; color: #8a4b1c; }
.kt-sheet input, .kt-sheet select, .kt-sheet textarea { display: block; box-sizing: border-box;
  width: 100%; margin-top: 6px; padding: 12px 14px; border-radius: 14px;
  border: 2px solid #b9c7d5; background: #fff; color: #1d2b3a;
  font: 500 18px/1.4 system-ui, -apple-system, sans-serif; resize: none;
  touch-action: pan-y; user-select: text; -webkit-user-select: text; }
/* An iPad has its own ideas of what these are like, and of how big. */
.kt-sheet select, .kt-sheet input[type="time"] { -webkit-appearance: none;
  appearance: none; height: 53px; }
.kt-sheet select { background: #fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8'%3E%3Cpath d='M1 1l5 5 5-5' fill='none' stroke='%234c6074' stroke-width='2'/%3E%3C/svg%3E") right 12px center / 12px no-repeat;
  padding-right: 30px; }
.kt-sheet .kt-date label { margin: 0; font-size: 15px; font-weight: 500;
  color: #4c6074; }
.kt-sheet input:focus, .kt-sheet select:focus, .kt-sheet textarea:focus { outline: none;
  border-color: #1f7ae0; }
.kt-sheet .kt-wrong { border-color: #d0402b; }
.kt-sheet .kt-count { float: right; }
.kt-sheet .kt-row { display: flex; flex-wrap: wrap; gap: 10px; }
.kt-sheet button { touch-action: pan-y; }
.kt-sheet .kt-row button { flex: 1 1 auto; min-height: 52px; font-weight: 700; }
.kt-sheet .kt-quiet { background: #dfe8f1; color: #1d2b3a; }
.kt-sheet .kt-quiet:active { background: #c9d6e3; }
.kt-sheet .kt-bin { background: #fbe3de; color: #a52a17; }
.kt-sheet .kt-bin:active { background: #f3c6bd; }
.kt-sheet button:disabled { opacity: 0.55; }
.kt-sheet ol { list-style: none; margin: 0 0 16px; padding: 0; display: grid;
  grid-template-columns: minmax(0, 1fr); gap: 8px; }
.kt-sheet li button { display: flex; align-items: center; gap: 12px; width: 100%;
  padding: 10px 14px; border-radius: 16px; background: #fff; color: #1d2b3a;
  text-align: left; box-shadow: 0 0 0 1px rgba(0,20,40,0.1); }
.kt-sheet li button:active { background: #e6f0fb; }
.kt-sheet li b { flex: none; min-width: 30px; height: 30px; border-radius: 15px;
  display: grid; place-items: center; font-size: 15px; color: #fff;
  background: #1f7ae0; }
.kt-sheet li[aria-current="true"] button { background: #fff3cd; }
.kt-sheet li div { min-width: 0; flex: 1; }
.kt-sheet li strong, .kt-sheet li small { display: block; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; line-height: 1.3; }
.kt-sheet li small { font-size: 15px; font-weight: 500; color: #4c6074; }
.kt-sheet .kt-made { list-style: none; margin: 0 0 16px; padding: 0;
  display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
.kt-sheet .kt-made li { padding: 12px 14px 14px; border-radius: 16px;
  background: #fff; box-shadow: 0 0 0 1px rgba(0,20,40,0.1); }
.kt-sheet .kt-made .kt-row { margin-top: 10px; }
.kt-sheet .kt-made .kt-row button { display: block; flex: 1 1 0; width: auto;
  padding: 0 10px; text-align: center; box-shadow: none; }
.kt-sheet .kt-made .kt-row button:first-child { background: #1f7ae0;
  color: #fff; }
.kt-sheet .kt-made .kt-row .kt-quiet { background: #dfe8f1; }
.kt-sheet .kt-told { color: #a52a17; font-weight: 700; }
.kt-sheet .kt-told:empty { display: none; }
.kt-sheet .kt-link { padding: 14px; border-radius: 14px; background: #fff3cd;
  text-align: center; font-size: 22px; font-weight: 800;
  overflow-wrap: anywhere; user-select: text; -webkit-user-select: text; }
/* A note is on the same paper as the scroll it was on. */
.k-thanking > div.kt-note { width: min(520px, 100%); background: #f8ecc9;
  color: #4a3218; }
.kt-note header { border-bottom: 2px solid rgba(122,74,34,0.25); }
.kt-note .kt-sheet { padding-top: 16px; font-size: 20px; }
.kt-note .kt-words { white-space: pre-wrap; overflow-wrap: anywhere; }
.kt-note h2, .kt-wide h2 { overflow-wrap: anywhere; }
`;

const PIN = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
  <path fill="currentColor" fill-rule="evenodd" d="M12 2a7.5 7.5 0 0 0-7.5 7.5
  C4.5 15 12 22 12 22s7.5-7 7.5-12.5A7.5 7.5 0 0 0 12 2Zm0 4.7a2.8 2.8 0 1 1 0
  5.6 2.8 2.8 0 0 1 0-5.6Z"/></svg>`;

type Mode = "off" | "make" | "take";

const HOW = [
  "Go anywhere in Kinsale and look at something you like. Then tap “Add a point”, and write a note about it.",
  "Each note becomes a glowing scroll, floating in the air for people to find.",
  "Do that for as many places as you want, up to 100. To change one, tap its scroll, or tap “Add a point” again without moving.",
  "When you are done, tap “Finish Tour”. You get a link to send to your friends, and it takes them round every place in turn.",
];

/** Makes an element, with words in it, and a class. */
function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  words = "",
  className = "",
): HTMLElementTagNameMap[K] {
  const one = document.createElement(tag);
  one.textContent = words;
  one.className = className;
  return one;
}

function button(
  words: string,
  className: string,
  press: () => void,
): HTMLButtonElement {
  const one = make("button", words, className);
  one.type = "button";
  one.addEventListener("click", press);
  return one;
}

/** A link as it is read out, without the start that nobody types. */
const bare = (link: string): string => link.replace(/^https?:\/\//, "");

function copyButton(link: string, className: string): HTMLButtonElement {
  const copy = button(t("Copy the link"), className, () => {
    void copyText(link).then(done => {
      copy.textContent = t(done ? "Copied!" : "Could not copy");
    });
  });
  return copy;
}

/** One that only does it the second time, having asked. */
function sureButton(
  words: string,
  asks: string,
  className: string,
  press: () => void,
): HTMLButtonElement {
  let asked = 0;
  const one = button(words, className, () => {
    const now = performance.now();
    if (asked) {
      if (now - asked > TOURS.sure * 1000) {
        press();
      }
      return;
    }
    asked = now;
    one.textContent = asks;
  });
  return one;
}

/** Something to type in, with what it is for over it, and how much more there
 *  is room for if it is a long one. */
function field(
  tag: "input" | "textarea",
  words: string,
  more: string,
  most: number,
  value: string,
): {label: HTMLElement; box: HTMLInputElement | HTMLTextAreaElement} {
  const label = make("label", words);
  if (more) {
    label.append(" ", make("small", more));
  }
  const box = document.createElement(tag);
  box.maxLength = most;
  box.value = value;
  box.autocomplete = "off";
  if (box instanceof HTMLTextAreaElement) {
    box.rows = 5;
    const count = make("small", "", "kt-count");
    const tell = (): void => {
      count.textContent = `${box.value.length} / ${most}`;
    };
    box.addEventListener("input", tell);
    tell();
    label.append(count);
  } else {
    box.type = "text";
    box.enterKeyHint = "done";
    box.addEventListener("keydown", e => {
      if ((e as KeyboardEvent).key === "Enter") {
        box.blur();
      }
    });
  }
  label.append(box);
  return {label, box};
}

export class Tours {
  readonly scrolls = new Scrolls();
  private mode: Mode = "off";
  /** The one they are making, or the one they are on. */
  private tour: Tour = newTour();
  /** Which of the places they were last sent to. */
  private now = 0;
  /** On their way there, still. */
  private going = false;
  /** The one that is being fetched. */
  private opening: string | null = null;
  /** What to do when the first dialog is put away. */
  private howShut: () => void = () => {};
  /** The one that is on its way to be saved. It is only sent once, whatever is
   *  tapped or shut and opened again meanwhile, and stays as it was sent. */
  private sending: Tour | null = null;
  /** The code of the one that they are on. */
  private code = "";
  /** The scroll that had to come down to them, and to where: see `rehang`. */
  private brought: {k: number; at: THREE.Vector3} | null = null;
  private readonly bar = make("div", "", "kt-tour ui-interactive");
  private readonly go = button("", "kt-go", () => this.pressGo());
  private readonly all = button("", "kt-all", () => this.pressAll());
  private readonly how;
  private readonly list;
  private readonly point;
  private readonly note;
  /** What to do with what has been typed, when that is put away. */
  private save: (withButton: boolean) => boolean | void = () => {};

  constructor(
    host: HTMLElement,
    private readonly fly: FlyCamera,
    /** Whether there is room for a scroll at a spot, and what is under it. */
    private readonly free: (at: THREE.Vector3) => boolean,
    private readonly under: (x: number, z: number, y: number) => number,
    private readonly rustle: () => void,
    /** Puts the sun where it is then, and leaves as they have it for themselves
     *  whatever is not said; and what they do have. */
    private readonly light: (when: Partial<Moment>) => void,
    private readonly own: () => Moment,
  ) {
    const sheet = document.createElement("style");
    sheet.textContent = CSS;
    document.head.append(sheet);
    for (const one of [this.go, this.all]) {
      one.classList.add("ui-interactive");
      one.addEventListener("pointerdown", e => e.stopPropagation());
      tapAnyway(one);
    }
    this.bar.append(this.go, this.all);
    this.bar.hidden = true;
    host.append(this.bar);
    // In this order, as the later ones come up over the ones before.
    this.how = buildDialog(host, "kt-sheet", () => this.howShut());
    this.list = buildDialog(host, "kt-sheet");
    this.note = buildDialog(host, "kt-sheet");
    this.point = buildDialog(host, "kt-sheet", how => this.save(how));
    for (const {card} of [this.how, this.list, this.point]) {
      card.classList.add("kt-wide");
    }
    this.note.card.classList.add("kt-note");
    fly.onTap = (eye, ray, wall) => {
      const k = this.bar.hidden ? -1 : this.scrolls.hit(eye, ray, wall);
      if (k < 0) {
        return false;
      }
      this.rustle();
      if (this.mode === "make") {
        this.edit(k);
      } else {
        this.read(k);
      }
      return true;
    };
    keepOverKeyboard(host);
  }

  // ---- making one ----------------------------------------------------------

  /** Goes on with one that they were in the middle of when the page went. */
  resume(): void {
    const was = keptTour();
    if (was?.places.length) {
      this.begin(was);
    }
  }

  /** They have asked to make one. */
  create(): void {
    if (this.mode !== "make") {
      this.leave();
      this.begin(keptTour() ?? newTour());
    }
    const {how} = this;
    how.title(t("Create a Tour"));
    how.done.textContent = t("Let's go!");
    how.body.replaceChildren(...HOW.map(line => make("p", t(line))));
    this.howShut = () => {};
    if (madeTours().length) {
      how.body.append(
        this.row(
          button(t("Tours you made before"), "kt-quiet", () => this.made()),
        ),
      );
    }
    how.show(true);
  }

  /** The ones they have saved, to go on again or to send to somebody else. */
  private made(): void {
    const {how} = this;
    how.title(t("Tours you made"));
    how.done.textContent = t("Done");
    // Whoever only came for one of these is not making another.
    this.howShut = () => {
      if (this.mode === "make" && !this.tour.places.length) {
        this.leave();
      }
    };
    const list = make("ul", "", "kt-made");
    for (const {code, name, places} of madeTours()) {
      const link = tourLink(code);
      const item = make("li");
      const start = button(t("Start"), "", () => {
        for (const one of how.body.querySelectorAll("button")) {
          one.disabled = true;
        }
        start.textContent = t("Loading…");
        history.replaceState(null, "", `#tour-${code}`);
        void this.open(code, Promise.resolve());
      });
      item.append(
        make("strong", name),
        make(
          "small",
          `${places === 1 ? t("1 place") : t("{} places", places)} · ${bare(link)}`,
        ),
        this.row(start, copyButton(link, "kt-quiet")),
      );
      list.append(item);
    }
    how.body.replaceChildren(
      list,
      this.row(
        button(
          t(
            this.tour.places.length
              ? "Go on with the one you are making"
              : "Make a new tour",
          ),
          "kt-quiet",
          () => how.show(false),
        ),
      ),
    );
    how.body.scrollTop = 0;
  }

  private begin(tour: Tour): void {
    this.mode = "make";
    this.tour = tour;
    this.keep();
  }

  /** After anything about it has changed. */
  private keep(): void {
    keepTour(this.tour);
    this.refresh();
  }

  private edit(k: number): void {
    const {tour, point} = this;
    if (this.sending === tour) {
      this.finish();
      return;
    }
    const old = tour.places[k] as TourPlace | undefined;
    // Where they are now, and not where they are by the time it is written.
    const at = old?.at ?? spotIn({...this.fly.whereabouts, unseen: false});
    point.title(old ? `${k + 1}. ${old.title}` : t("Add a point"));
    point.done.textContent = t("Save");
    const title = field(
      "input",
      t("What is this place called?"),
      "",
      TOURS.title,
      old?.title ?? "",
    );
    const note = field(
      "textarea",
      t("Your note about it"),
      "",
      TOURS.note,
      old?.note ?? "",
    );
    const when = this.askWhen(old);
    const wrong = make("p", "", "kt-told");
    wrong.setAttribute("role", "status");
    this.save = withButton => {
      const said = {
        title: title.box.value.trim(),
        note: note.box.value.trim(),
      };
      // Put away with nothing written, they did not mean to.
      if (!withButton && !old && !said.title && !said.note) {
        this.light({});
        return;
      }
      const then = when.read();
      if (!then) {
        wrong.textContent = t(
          "There is no such day. Fill in the day, the month and the year, or leave all three empty.",
        );
        wrong.scrollIntoView({block: "nearest"});
        return false;
      }
      this.light({});
      const place = {
        at,
        ...said,
        ...then,
        title: said.title || t(`Place`) + ` ${k + 1}`,
      };
      tour.places[k] = place;
      this.keep();
      this.listAgain();
    };
    const away = (): void => {
      point.show(false);
      this.light({});
      if (old) {
        tour.places.splice(k, 1);
        this.keep();
        this.listAgain();
      }
    };
    const row = make("div", "", "kt-row");
    row.append(
      old
        ? sureButton(
            t("Delete this place"),
            t("Really delete it?"),
            "kt-bin",
            away,
          )
        : button(t("Don't add it"), "kt-quiet", away),
    );
    point.body.replaceChildren(title.label, note.label, when.root, wrong, row);
    ownKeys([
      {box: title.box, under: title.label, prose: true},
      {box: note.box, under: note.label, prose: true},
    ]);
    point.show(true, this.list.open ? undefined : this.go);
  }

  /** The day and the time that it is to be there. The town behind the card is
   *  lit as it will be, to see what has been chosen. */
  private askWhen(old: TourPlace | undefined): {
    root: HTMLElement;
    /** What has been filled in, or null if that is not a day. */
    read(): Pick<TourPlace, "date" | "minutes"> | null;
  } {
    const root = make("fieldset");
    root.append(
      make("legend", t("When is it there?")),
      make(
        "p",
        t(
          "Only if it matters: for a sunset, or for something that happened long ago.",
        ),
        "kt-small",
      ),
    );
    const {year, month, day} = old?.date ? whenOf(old) : {};
    const number = (
      words: string,
      most: number,
      value: number | undefined,
    ): HTMLInputElement => {
      const box = make("input");
      box.type = "text";
      box.inputMode = "numeric";
      box.maxLength = most;
      box.autocomplete = "off";
      box.placeholder = t(words);
      box.setAttribute("aria-label", t(words));
      box.value = value ? String(value) : "";
      return box;
    };
    const dayBox = number("Day", 2, day);
    const yearBox = number("Year", 4, year);
    const monthBox = make("select");
    monthBox.setAttribute("aria-label", t("Month"));
    monthBox.append(new Option(t("Month"), ""));
    for (let m = 1; m <= 12; m++) {
      monthBox.append(new Option(monthName(m), String(m)));
    }
    monthBox.value = month ? String(month) : "";
    const timeBox = make("input");
    timeBox.type = "time";
    timeBox.setAttribute("aria-label", t("Time of day"));
    timeBox.value = old?.minutes === undefined ? "" : clockOf(old.minutes);

    const read = (): Pick<TourPlace, "date" | "minutes"> | null => {
      const said: Pick<TourPlace, "date" | "minutes"> = {};
      const parts = [yearBox, monthBox, dayBox].map(({value}) => value.trim());
      if (parts.some(part => part)) {
        const date = parts.every(part => /^\d+$/.test(part))
          ? dateOf(Number(parts[0]), Number(parts[1]), Number(parts[2]))
          : null;
        if (!date) {
          return null;
        }
        said.date = date;
      }
      const [hours, minutes] = timeBox.value.split(":").map(Number);
      if (Number.isInteger(minutes)) {
        said.minutes = hours * 60 + minutes;
      }
      return said;
    };
    const look = (): void => {
      const said = read();
      this.light(said ? whenOf({title: "", note: "", at: "", ...said}) : {});
    };
    const quick = make("div", "", "kt-row kt-times");
    for (const [name, at] of [
      ["Sunrise", sun => sun.rise + CLOCK.after],
      ["Midday", sun => sun.noon],
      ["Sunset", sun => sun.set - CLOCK.before],
      ["Night", () => CLOCK.night],
    ] as ReadonlyArray<
      [string, (sun: ReturnType<typeof sunTimes>) => number]
    >) {
      quick.append(
        button(t(name), "kt-quiet", () => {
          const said = read();
          const on = said ? whenOf({title: "", note: "", at: "", ...said}) : {};
          timeBox.value = clockOf(at(sunTimes({...this.own(), ...on})));
          look();
        }),
      );
    }
    for (const box of [dayBox, monthBox, yearBox, timeBox]) {
      box.addEventListener("change", look);
    }
    const days = make("div", "", "kt-date");
    days.append(dayBox, monthBox, yearBox);
    const times = make("div", "", "kt-date");
    // An empty one says nothing at all for itself on an iPad.
    const timeLabel = make("label", t("Time of day"));
    timeLabel.append(timeBox);
    times.append(
      timeLabel,
      button(t("Clear"), "kt-quiet", () => {
        for (const box of [dayBox, monthBox, yearBox, timeBox]) {
          box.value = "";
        }
        look();
      }),
    );
    root.append(days, times, quick);
    ownKeys([
      {box: dayBox, under: days, digits: true},
      {box: yearBox, under: days, digits: true},
    ]);
    for (const box of [dayBox, yearBox]) {
      // There is no "change" from our own keys.
      box.addEventListener("input", e => {
        if (!e.isTrusted) {
          look();
        }
      });
    }
    look();
    return {root, read};
  }

  private add(): void {
    const {places} = this.tour;
    const here = stillAt(places, this.fly.whereabouts);
    if (here < 0 && places.length >= TOURS.most) {
      this.finish(
        t("That is 100 places, which is as many as there is room for."),
      );
      return;
    }
    this.edit(here < 0 ? places.length : here);
  }

  /** Everything in it, to be looked over and sent. */
  private finish(told = ""): void {
    const {tour, list} = this;
    list.title(t("Finish Tour"));
    list.done.textContent = t("Back");
    if (tour.places.length === 0) {
      list.body.replaceChildren(
        make(
          "p",
          t(
            "There is nothing in your tour yet. Go somewhere you like, and tap “Add a point”.",
          ),
        ),
        this.row(
          button(t("Stop making a tour"), "kt-quiet", () => this.scrap()),
        ),
      );
      list.show(true, this.all);
      return;
    }
    const name = field(
      "input",
      t("What is your tour called?"),
      "",
      TOURS.name,
      tour.name,
    );
    const author = field(
      "input",
      t("Your name"),
      t("(only if you want to: a first name or a nickname is best)"),
      TOURS.author,
      tour.author,
    );
    name.box.addEventListener("input", () => {
      tour.name = name.box.value;
      name.box.classList.remove("kt-wrong");
      keepTour(tour);
    });
    author.box.addEventListener("input", () => {
      tour.author = author.box.value;
      keepAuthor(tour.author);
      keepTour(tour);
    });
    const wrong = make("p", told, "kt-told");
    wrong.setAttribute("role", "status");
    const send = button(t("Save my tour"), "", () => {
      if (!tour.name.trim()) {
        wrong.textContent = t("Give your tour a name first.");
        name.box.classList.add("kt-wrong");
        name.box.scrollIntoView({block: "center"});
        name.box.focus();
        return;
      }
      if (this.sending) {
        return;
      }
      this.sending = tour;
      this.finish();
      sendTour(tour)
        .then(code => {
          this.sending = null;
          rememberTour(code, tour);
          // Unless they have started on another meanwhile.
          if (this.tour === tour) {
            keepTour(null);
            this.sent(tour, code);
          }
        })
        .catch((e: unknown) => {
          console.warn("No tour:", e);
          this.sending = null;
          if (this.tour === tour) {
            this.finish(
              t(
                "It could not be saved just now. Your tour is still here, so try again in a little while.",
              ),
            );
          }
        });
    });
    const sending = this.sending === tour;
    if (sending) {
      send.textContent = t("Saving…");
    }
    list.body.replaceChildren(
      name.label,
      author.label,
      make("p", t("Tap a place to change it."), "kt-small"),
      this.places(k => this.edit(k)),
      make(
        "p",
        t(
          "Anybody with the link can read your tour, so don't put in anything private.",
        ),
        "kt-small",
      ),
      wrong,
      this.row(
        send,
        sureButton(
          t("Throw it away"),
          t("Really throw all of it away?"),
          "kt-bin",
          () => this.scrap(),
        ),
      ),
    );
    ownKeys([
      {box: name.box, under: name.label, prose: true},
      {box: author.box, under: author.label, prose: true},
    ]);
    for (const one of list.body.querySelectorAll("input, button")) {
      (one as HTMLInputElement | HTMLButtonElement).disabled = sending;
    }
    list.show(true, this.all);
  }

  /** If it is behind the one that has just been shut, it is out of date. */
  private listAgain(): void {
    const {list} = this;
    if (list.open && this.mode === "make") {
      const {scrollTop} = list.body;
      this.finish();
      list.body.scrollTop = scrollTop;
    }
  }

  private scrap(): void {
    keepTour(null);
    this.list.show(false);
    this.leave();
  }

  private sent(tour: Tour, code: string): void {
    const {list} = this;
    // The making is over, and what is left on the glass is the tour itself.
    this.take(tour, code);
    const link = tourLink(code);
    list.title(t("Your tour is ready!"));
    list.done.textContent = t("Done");
    list.body.replaceChildren(
      make("p", t("Send this link to anybody, and they can go on your tour:")),
      make("p", bare(link), "kt-link"),
      make(
        "p",
        t(
          "You can find it again on this device: tap “Create a Tour”, and then “Tours you made before”.",
        ),
        "kt-small",
      ),
      this.row(
        copyButton(link, ""),
        button(t("Go on the tour"), "kt-quiet", () => {
          list.show(false);
          this.fliesTo(0);
        }),
      ),
    );
    list.body.scrollTop = 0;
    // They may have shut it while it was being saved, and this is the link.
    list.show(true, this.all);
  }

  // ---- going on one --------------------------------------------------------

  /** Whether the address is that of a tour, and to be left alone. */
  get addressed(): boolean {
    return this.mode === "take" || this.opening !== null;
  }

  /** For an address with the code of one in it: where it starts, once it has
   *  come. `ready` is when there is a town to show it in. */
  async open(code: string, ready: Promise<unknown>): Promise<void> {
    this.opening = code;
    let tour: Tour | null = null;
    let words =
      "There is no tour with that code. Check the link, and try again.";
    try {
      tour = await fetchTour(code);
    } catch (e) {
      console.warn("No tour:", e);
      words =
        "The tour could not be fetched. Check that you are on the internet, and try again.";
    }
    await ready;
    if (this.opening === code) {
      this.opening = null;
    }
    if (tourIn(location.hash) !== code) {
      return;
    }
    if (!tour) {
      const {how} = this;
      this.howShut = () => {};
      how.title(t("Tour"));
      how.done.textContent = t("Done");
      how.body.replaceChildren(make("p", t(words)));
      how.show(true);
      return;
    }
    this.how.show(false);
    this.take(tour, code);
    this.fliesTo(0);
    this.about();
  }

  private take(tour: Tour, code: string): void {
    this.code = code;
    this.mode = "take";
    this.tour = tour;
    this.now = 0;
    history.replaceState(null, "", `#tour-${code}`);
    this.refresh();
  }

  /** What the tour is, and all that is in it. */
  private about(from?: HTMLElement): void {
    const {tour, list, code: parent} = this;
    const {length} = tour.places;
    list.title(tour.name);
    list.done.textContent = t(from ? "Done" : "Let's go!");
    const about: Array<HTMLElement> = [];
    if (tour.author) {
      about.push(make("p", `${t("By")} ${tour.author}`));
    }
    about.push(
      make(
        "p",
        t(
          length > 1
            ? "Tap a glowing scroll to read it. “Next Spot” takes you on to the next place."
            : "Tap the glowing scroll to read it.",
        ),
      ),
    );
    const edit = (): void => {
      list.show(false);
      this.leave();
      // A copy, so that this one stays as it is until that has been saved. It
      // is from whoever is changing it now, if they have ever said who.
      this.begin({
        ...structuredClone(tour),
        author: keptAuthor() || tour.author,
        parent_tour: parent,
      });
      this.finish();
    };
    const making = keptTour()?.places.length;
    list.body.replaceChildren(
      ...about,
      this.places(k => {
        list.show(false);
        this.fliesTo(k);
      }, this.now),
      make(
        "p",
        t(
          "If you change this tour, yours is saved with a new link. This one stays as it is.",
        ),
        "kt-small",
      ),
      this.row(
        making
          ? sureButton(
              t("Change this tour"),
              t("Really? The one you were making will be lost."),
              "kt-quiet",
              edit,
            )
          : button(t("Change this tour"), "kt-quiet", edit),
        button(t("Leave the tour"), "kt-quiet", () => {
          list.show(false);
          this.leave();
        }),
      ),
    );
    list.show(true, from);
  }

  private read(k: number): void {
    const {note, tour} = this;
    const {title, note: words} = tour.places[k];
    this.now = k;
    this.refresh();
    note.title(title);
    note.done.textContent = t("Done");
    const when = whenIn(tour.places[k]);
    note.body.replaceChildren(
      ...(when ? [make("p", when, "kt-date-line")] : []),
      make("p", words, "kt-words"),
    );
    if (tour.places.length > 1) {
      note.body.append(
        this.row(
          button(this.onward(), "", () => {
            note.show(false);
            this.pressGo();
          }),
        ),
      );
    }
    note.show(true);
  }

  private onward(): string {
    const last = this.now === this.tour.places.length - 1;
    return t(last ? "Back to the start" : "Next Spot");
  }

  private fliesTo(k: number): void {
    const place = this.tour.places[k];
    if (this.fly.flyBack(spotOf(place))) {
      this.now = k;
      this.going = true;
      this.brought = null;
      this.light(whenOf(place));
      this.refresh();
    }
  }

  /** Off it, and the town is as it was. */
  private leave(): void {
    if (this.mode === "take") {
      history.replaceState(null, "", location.pathname + location.search);
      this.light({});
    }
    this.mode = "off";
    this.brought = null;
    this.tour = newTour();
    this.refresh();
  }

  // ---- what is on the glass ------------------------------------------------

  private pressGo(): void {
    if (this.mode === "make") {
      this.add();
    } else {
      this.fliesTo((this.now + 1) % this.tour.places.length);
    }
  }

  private pressAll(): void {
    if (this.mode === "make") {
      this.finish();
    } else {
      this.about(this.all);
    }
  }

  private row(...buttons: Array<HTMLElement>): HTMLElement {
    const row = make("div", "", "kt-row");
    row.append(...buttons);
    return row;
  }

  private places(pick: (k: number) => void, now = -1): HTMLElement {
    const list = make("ol");
    this.tour.places.forEach((place, k) => {
      const {title} = place;
      const note = [whenIn(place), place.note].filter(Boolean).join(" · ");
      const item = make("li");
      const one = button("", "", () => pick(k));
      const words = make("div");
      words.append(make("strong", title));
      if (note) {
        words.append(make("small", note));
      }
      one.append(make("b", String(k + 1)), words);
      item.setAttribute("aria-current", String(k === now));
      item.append(one);
      list.append(item);
    });
    return list;
  }

  /** The buttons, and the scrolls, after anything has changed. */
  private refresh(): void {
    const {go, all, mode, tour, now} = this;
    const {length} = tour.places;
    const words = make("span");
    const count = make("small");
    if (mode === "make") {
      go.innerHTML = PIN;
      go.append(t("Add a point"));
      words.textContent = t("Finish Tour");
      count.textContent = length ? String(length) : "";
    } else if (mode === "take") {
      go.replaceChildren(this.onward());
      words.textContent = tour.places[now].title;
      count.textContent = `${now + 1} / ${length}`;
    }
    go.hidden = mode === "take" && length < 2;
    const name = make("div");
    name.append(words);
    // What day it is there, for whoever does not open the scroll.
    const when = mode === "take" ? whenIn(tour.places[now]) : "";
    if (when) {
      name.append(make("small", when, "kt-on"));
    }
    all.replaceChildren("📜", name, count);
    this.scrolls.show(
      tour.places.map((place, k) =>
        // Whoever is making it has to be able to find the others too.
        place.note || mode === "make"
          ? k === this.brought?.k
            ? this.brought.at
            : this.hangs(spotOf(place))
          : null,
      ),
    );
  }

  /** Where the scroll is for a place: in front of whoever comes to it. */
  private hangs(spot: ReturnType<typeof spotOf>): THREE.Vector3 {
    const {ahead, over, clear} = TOURS.scroll;
    const pitch = spot.pitch ?? -0.1;
    const [c, s] = [Math.cos(pitch), Math.sin(pitch)];
    const way = new THREE.Vector3(
      -Math.sin(spot.yaw) * c,
      s,
      -Math.cos(spot.yaw) * c,
    );
    const eyes = new THREE.Vector3(spot.x, eyesOf(spot), spot.z);
    const at = new THREE.Vector3();
    for (const far of ahead) {
      at.copy(eyes).addScaledVector(way, far);
      at.y += over;
      at.y = Math.max(at.y, this.under(at.x, at.z, at.y) + clear);
      // With a wall in the way it is on this side of it.
      if (this.free(at)) {
        return at;
      }
    }
    return at.copy(eyes).setY(eyes.y + over);
  }

  /** `shows` is whether there is room on the glass for any of this. */
  update(camera: THREE.Camera, shows: boolean, dt: number): void {
    const hidden = this.mode === "off" || !shows;
    if (this.bar.hidden !== hidden) {
      this.bar.hidden = hidden;
    }
    if (this.going && !this.fly.swooping) {
      this.going = false;
      this.rehang();
    }
    this.scrolls.update(camera, this.mode === "take" ? this.now : -1, dt);
  }

  /** With gravity on they cannot stay up where it was left, and come down with
   *  it well over their heads: it comes down too. */
  private rehang(): void {
    const place = this.tour.places[this.now];
    if (!place?.note || this.mode !== "take") {
      return;
    }
    const spot = spotOf(place);
    const here = this.fly.whereabouts;
    if (
      this.fly.gravity &&
      spot.flies &&
      Math.abs(eyesOf(spot) - eyesOf(here)) > TOURS.same
    ) {
      const at = this.hangs({...here, pitch: 0});
      this.brought = {k: this.now, at};
      this.scrolls.move(this.now, at);
    }
  }
}

/** The months as they are called here, or 12월. */
function monthName(month: number): string {
  return new Intl.DateTimeFormat(keptLanguage() === "ko" ? "ko" : "en-IE", {
    month: "long",
    timeZone: "UTC",
  }).format(Date.UTC(2000, month - 1, 1));
}

/** What day and what time it is at a place, to be read; or nothing. */
function whenIn(place: TourPlace): string {
  const {year, month, day, minutes} = whenOf(place);
  const parts: Array<string> = [];
  if (year && month) {
    parts.push(
      keptLanguage() === "ko"
        ? `${year}년 ${month}월 ${day}일`
        : `${day} ${monthName(month)} ${year}`,
    );
  }
  if (minutes !== undefined) {
    parts.push(clockOf(minutes));
  }
  return parts.join(", ");
}

/** A keyboard comes up over the bottom of the page on a tablet, and says nothing
 *  of it but to `visualViewport`. The cards are fitted into what is left. */
function keepOverKeyboard(host: HTMLElement): void {
  const seen = window.visualViewport;
  if (!seen) {
    return;
  }
  const fit = (): void => {
    const typing = document.activeElement?.matches("input, textarea");
    // Not for somebody who has only zoomed in.
    const up = typing && seen.height < window.innerHeight - 80;
    host.style.setProperty("--shown", up ? `${seen.height}px` : "100%");
    host.style.setProperty("--from", up ? `${seen.offsetTop}px` : "0px");
    if (!typing && window.scrollY > 0) {
      // An iPhone pushes the page up for one, and can leave it there.
      window.scrollTo(0, 0);
    }
  };
  seen.addEventListener("resize", fit);
  seen.addEventListener("scroll", fit);
  document.addEventListener("focusout", () => setTimeout(fit, 60));
}
