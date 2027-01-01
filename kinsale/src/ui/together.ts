import {joinUrl, qrSquare} from "../../../shared/qr";
import {tapAnyway} from "../../../shared/tapAnyway";
import {TOGETHER} from "../config";
import {t} from "../core/words";
import {FOR_CHILDREN, type Host, Listed, Lookout} from "../together/around";
import {chooseName, inventName, myName} from "../together/names";
import type {Friends} from "../together/friends";
import {type News, type Party, codeIn, isCode} from "../together/party";
import {buildDialog} from "./dialog";
import {ownKeys} from "./ownKeys";
import {copyText} from "./sharing";

// The two people in the row along the top, and what they open: what they are
// called, and a choice of inviting others or going to join them. Once they are
// in a game together it is who else is in it, with a way to each of them, and
// the code for anybody who has still to come.

const PEOPLE = `<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"
  fill="currentColor"><circle cx="8.2" cy="7.6" r="3.6"/><path d="M1.4 19.4c0-4
  3-6.6 6.8-6.6s6.8 2.6 6.8 6.6c0 .6-.4 1-1 1H2.4c-.6 0-1-.4-1-1Z"/>
  <circle cx="16.800" cy="8.600" r="2.900"/><path d="M16.700 20.400h4.900c.6 0 1-.4
  1-1 0-3.500-2.300-5.900-5.800-5.900-.8 0-1.500.1-2.200.4 1.500 1.400 2.300 3.300 2.300
  5.500 0 .4-.1.7-.2 1Z"/></svg>`;

const CSS = `
.k-hud .k-together { position: absolute; display: grid; place-items: center;
  top: calc(env(safe-area-inset-top) + 12px);
  right: calc(max(12px, env(safe-area-inset-right)) + 192px);
  width: 52px; height: 52px; padding: 0; }
.k-hud .k-together.on { background: #1f9d55; border-color: #c9f2d9; }
.k-together i { position: absolute; right: -7px; top: -7px; min-width: 24px;
  height: 24px; box-sizing: border-box; padding: 0 5px; border-radius: 12px;
  background: #fff; color: #14683a; font: 800 15px/24px system-ui, sans-serif;
  text-align: center; }
.k-together i:empty { display: none; }
.k-driving .k-hud .k-together, .k-racing .k-hud .k-together { display: none; }
/* On a phone held upright the sound is in the settings, and so everything
   else moves up one: see ui/hud.ts. */
@media (orientation: portrait) and (max-width: 640px) {
  .k-hud .k-together {
    right: calc(max(12px, env(safe-area-inset-right)) + 128px); }
}
@media (max-width: 400px) {
  .k-hud .k-together {
    right: calc(max(12px, env(safe-area-inset-right)) + 116px); }
}
/* And on the smallest, with the way home there too, it goes under the settings,
   and the button for getting off moves over for it. */
@media (max-width: 370px) {
  .k-hud.k-among .k-together { right: max(12px, env(safe-area-inset-right));
    top: calc(calc(env(safe-area-inset-top) + 12px) + 62px); }
  .k-among ~ .k-ride.up { padding-right: 62px; }
  .k-choosing.k-among .k-together { visibility: hidden; }
}
@media (max-height: 480px) and (min-width: 821px) {
  .k-places { padding-right:
    calc(max(12px, env(safe-area-inset-right)) + 256px); }
}
@media (max-height: 480px) and (max-width: 820px) {
  .k-choosing .k-together { visibility: hidden; }
}
.k-party { padding: 2px 20px 20px; min-height: 0; overflow: hidden auto;
  touch-action: pan-y; overscroll-behavior: contain; line-height: 1.35;
  -webkit-overflow-scrolling: touch; }
.k-party[hidden], .k-party [hidden] { display: none !important; }
.k-party p { margin: 0 0 14px; font-weight: 500; color: #4c6074; }
/* Or it cannot be moved over in one piece: see ui/slideRows.ts. */
.k-party label { display: block; }
.k-party h3 { margin: 20px 0 8px; font-size: 17px; }
.k-party button { min-height: 52px; font-weight: 700; touch-action: pan-y; }
.k-party button:disabled { opacity: 0.5; }
.k-party .big { width: 100%; min-height: 64px; font-size: 21px;
  background: #1f9d55; }
.k-party .big:active { background: #17804a; }
.k-party .quiet { background: #dfe8f1; color: #1d2b3a; }
.k-party .quiet:active { background: #c9d6e3; }
.k-party .row { display: flex; gap: 8px; margin: 6px 0 16px; }
.k-party input { flex: 1; min-width: 0; box-sizing: border-box; height: 52px;
  padding: 0 14px; border-radius: 14px; border: 2px solid #b9c7d5;
  background: #fff; color: #1d2b3a; font: 600 19px/1.2 system-ui, sans-serif;
  user-select: text; -webkit-user-select: text; }
.k-party input:focus { outline: none; border-color: #1f7ae0; }
.k-party input.code { text-transform: uppercase; letter-spacing: 0.2em; }
.k-party input.code::placeholder { letter-spacing: 0.2em; color: #a9b8c6; }
.k-party .wrong { padding: 10px 14px; border-radius: 14px; color: #8c2413;
  background: #fbe3de; }
.k-party ul { list-style: none; margin: 0 0 14px; padding: 0; display: grid;
  gap: 8px; }
.k-party li { display: flex; align-items: center; gap: 12px; min-height: 52px;
  padding: 6px 6px 6px 14px; border-radius: 30px; background: #fff;
  box-shadow: 0 0 0 1px rgba(0,20,40,0.1); font-size: 18px; }
.k-party li > i { flex: none; width: 16px; height: 16px; border-radius: 50%; }
.k-party li > span { flex: 1; min-width: 0; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; }
.k-party li small { padding-right: 14px; font-size: 15px; font-weight: 500; color: #4c6074; }
.k-party li button { flex: none; min-height: 46px; }
.k-party .come { display: flex; align-items: center; gap: 18px;
  margin: 0 0 14px; }
.k-party .come svg { flex: none; width: 148px; height: 148px;
  border-radius: 12px; }
.k-party .come strong { display: block; margin-top: 4px; font-size: 32px;
  letter-spacing: 0.12em; color: #1d2b3a; }
.k-party .come p { margin: 0; }
@media (max-width: 400px) {
  .k-party .come { gap: 12px; }
  .k-party .come svg { width: 124px; height: 124px; }
  .k-party .come strong { font-size: 26px; }
}
.k-news { position: absolute; left: 0; right: 0; margin: auto;
  width: fit-content; max-width: 84%; box-sizing: border-box;
  bottom: calc(max(24px, env(safe-area-inset-bottom)) + 20px);
  padding: 12px 22px; border-radius: 999px; pointer-events: none;
  color: #fff; background: rgba(20,40,60,0.86); text-align: center;
  font: 700 18px/1.3 system-ui, -apple-system, sans-serif; opacity: 0;
  transform: translateY(20px); transition: opacity 220ms, transform 220ms; }
.k-news.on { opacity: 1; transform: none; }
`;

const NEWS: Record<News, (who: string) => string> = {
  came: who => `👋 ${t("{} is here!", who)}`,
  went: who => t("{} has gone.", who),
  ended: who =>
    who ? t("{} has stopped the game.", who) : t("The game has ended."),
  lost: who => t("Waiting for {} to come back…", who),
  back: () => t("You are all together again!"),
};

const make = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  words = "",
): HTMLElementTagNameMap[K] => {
  const one = document.createElement(tag);
  one.className = className;
  one.textContent = words;
  return one;
};

const button = (
  words: string,
  className: string,
  press: () => void,
): HTMLButtonElement => {
  const one = make("button", className, words);
  one.type = "button";
  one.addEventListener("click", press);
  tapAnyway(one);
  return one;
};

export interface Talk {
  /** With the dialog up, for somebody whose invitation came to nothing. */
  open(): void;
  /** Says something for a moment, along the bottom. */
  say(words: string): void;
  /** Called every frame: some of them may have gone indoors, or come out. */
  update(): void;
  /** And out of the way, for somebody who is being taken to the others. */
  shut(): void;
}

export function buildTogether(
  host: HTMLElement,
  hud: HTMLElement,
  party: Party,
  friends: Friends,
  goTo: (seat: number) => void,
): Talk {
  const sheet = document.createElement("style");
  sheet.textContent = CSS;
  document.head.append(sheet);

  const people = make("button", "k-together ui-interactive");
  people.type = "button";
  people.innerHTML = PEOPLE;
  people.setAttribute("aria-label", t("Play together"));
  const count = make("i");
  people.append(count);
  tapAnyway(people);
  hud.append(people);

  const news = make("div", "k-news");
  news.setAttribute("role", "status");
  host.append(news);
  let old = 0;
  const say = (words: string): void => {
    news.textContent = words;
    news.classList.add("on");
    window.clearTimeout(old);
    old = window.setTimeout(
      () => news.classList.remove("on"),
      TOGETHER.news * 1000,
    );
  };
  party.onNews = (what, who) => say(NEWS[what](who));

  const dialog = buildDialog(host, "k-party", () => {
    keepName();
    noKeys();
    lookout.look(false);
    // It has been read, and is not for the next time.
    party.failed = "none";
  });
  dialog.title(t("Play together"));
  // The card is for one thing at a time, and the rest of it is hidden.
  const alone = make("div");
  const busy = make("div");
  const on = make("div");
  dialog.body.append(alone, busy, on);

  // On their own.

  const label = make("label", "", t("Your name"));
  const name = make("input");
  name.maxLength = TOGETHER.name;
  name.autocomplete = "off";
  name.spellcheck = false;
  const keepName = (): void => {
    chooseName(name.value);
    name.value = myName();
    party.changed();
  };
  name.addEventListener("change", keepName);
  const dice = button("🎲", "quiet", () => {
    name.value = inventName();
    keepName();
  });
  dice.setAttribute("aria-label", t("Another name"));
  const named = make("div", "row");
  named.append(name, dice);
  label.append(named);

  const wrong = make("p", "wrong");
  const invite = button(`👋 ${t("Invite someone")}`, "big", () => {
    keepName();
    void party.invite();
  });
  const near = make("p");
  const hosts = make("ul");
  const code = make("input", "code");
  code.placeholder = "-".repeat(TOGETHER.code);
  code.autocapitalize = "characters";
  code.autocomplete = "off";
  code.spellcheck = false;
  code.setAttribute("aria-label", t("Their code"));
  const join = (to: string): void => {
    keepName();
    void party.join(to);
  };
  const enter = button(t("Join"), "", () => join(codeIn(code.value)));
  code.addEventListener("input", () => {
    // A whole link pasted in is as good.
    code.value = codeIn(code.value);
    enter.disabled = !isCode(code.value);
  });
  code.addEventListener("keydown", e => {
    if (e.key === "Enter" && !enter.disabled) {
      enter.click();
    }
  });
  const typed = make("div", "row");
  typed.append(code, enter);
  alone.append(
    label,
    wrong,
    invite,
    make("h3", "", t("Join someone near you")),
    near,
    hosts,
    make("h3", "", t("Or type in their code")),
    typed,
    make("p", "", t("With their code you can join from anywhere.")),
  );
  const noKeys = ownKeys([
    {box: name, under: label},
    {box: code, under: typed, only: TOGETHER.alphabet},
  ]);

  const list = (who: Array<Host> | null, more: boolean): void => {
    near.hidden = (who?.length ?? 0) > 0;
    near.textContent = more
      ? t("Looking for people near you…")
      : who
        ? FOR_CHILDREN
          ? t("Nobody found near you yet. You can always use their code.")
          : t("Nobody near you has invited anyone yet.")
        : t("Ask them for their code.");
    hosts.replaceChildren(
      ...(who ?? []).map(one => {
        const row = make("li");
        row.append(
          make("span", "", one.name),
          button(t("Join"), "", () => join(one.code)),
        );
        return row;
      }),
    );
  };
  const lookout = new Lookout(list);

  // On the way in, or lost.

  const wait = make("p");
  busy.append(
    wait,
    button(t("Stop"), "quiet", () => party.leave()),
  );

  // In it.

  const come = make("div", "come");
  const invites = make("div");
  const spelt = make("strong");
  invites.append(make("p", "", t("Scan this, or type in the code:")), spelt);
  const copy = button(t("Copy the link"), "quiet", () => {
    void copyText(joinUrl(party.code)).then(done => {
      copy.textContent = done ? t("Copied!") : t("It could not be copied.");
    });
  });
  const sent = make("div", "row");
  sent.append(copy);
  const here = make("ul");
  const empty = make("p", "", t("Nobody else is here yet."));
  on.append(
    come,
    sent,
    make("p", "", t("Only give it to people you know.")),
    make("h3", "", t("Who is here")),
    here,
    empty,
    button(t("Stop playing together"), "quiet", () => party.leave()),
  );
  let drawn = "";

  const listed = new Listed();
  const draw = (): void => {
    const {stage, others, failed} = party;
    alone.hidden = stage !== "alone";
    busy.hidden = stage !== "busy" && stage !== "lost";
    on.hidden = stage !== "on";
    if (alone.hidden) {
      noKeys();
    }
    people.classList.toggle("on", stage === "on" || stage === "lost");
    count.textContent = stage === "on" ? String(others.size + 1) : "";
    wait.textContent =
      stage === "lost"
        ? t("Looking for the others. This goes on by itself while you play.")
        : party.waiting
          ? t("Waiting for them to let you in…")
          : t("One moment…");
    wrong.hidden = failed === "none";
    wrong.textContent =
      failed === "full"
        ? t("There is no room for any more in that game.")
        : failed === "no"
          ? t("They did not let you in this time.")
          : t("That did not work. Check the code, and try again.");
    if (stage === "on" && party.code !== drawn) {
      drawn = party.code;
      copy.textContent = t("Copy the link");
      spelt.textContent = drawn;
      come.replaceChildren(qrSquare(joinUrl(drawn)), invites);
    }
    empty.hidden = others.size > 0;
    // Everybody, and this player first: it is a list of who is in the game.
    const own = make("li");
    const mine = make("i");
    mine.style.background = TOGETHER.colours[party.seat];
    own.append(mine, make("span", "", myName()), make("small", "", t("You")));
    here.replaceChildren(
      own,
      ...[...others.values()].map(one => {
        const row = make("li");
        const dot = make("i");
        dot.style.background = TOGETHER.colours[one.seat];
        row.append(
          dot,
          make("span", "", one.name),
          friends.find(one.seat)?.indoors
            ? make("small", "", t("Indoors"))
            : button(t("Go to"), "", () => {
                dialog.show(false);
                goTo(one.seat);
              }),
        );
        return row;
      }),
    );
    lookout.look(dialog.open && stage === "alone");
    const room = others.size + 1 < TOGETHER.most;
    listed.as(
      stage === "on" && party.isHost && room
        ? {code: party.code, name: myName()}
        : null,
    );
  };
  party.onChange = draw;

  const open = (): void => {
    name.value = myName();
    code.value = "";
    enter.disabled = true;
    hosts.replaceChildren();
    near.hidden = false;
    near.textContent = t("Looking for people near you…");
    dialog.show(true, people);
    draw();
  };
  people.addEventListener("click", open);
  let inside = "";
  const update = (): void => {
    const now = [...party.others.keys()]
      .filter(seat => friends.find(seat)?.indoors)
      .join();
    if (now !== inside) {
      inside = now;
      draw();
    }
  };
  draw();
  return {
    open,
    say,
    update,
    shut: () => {
      noKeys();
      lookout.look(false);
      dialog.show(false);
    },
  };
}
