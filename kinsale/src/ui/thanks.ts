import thanksUrl from "../assets/thanks.png";
import bookkeepUrl from "../assets/thanks/bookkeep-kinsale.png";
import hegartyUrl from "../assets/thanks/hegarty-horgan.png";
import homeDashUrl from "../assets/thanks/home-dash.png";
import kidzFunUrl from "../assets/thanks/kidz-fun-art.png";
import {t} from "../core/words";
import {tapAnyway} from "../../../shared/tapAnyway";

// The two hands in the row along the top, and what they open: the logos of
// everybody the game has to thank, each of them the way to their own site.

/** In the order they are shown. A logo that is only a picture has the name put
 *  beside it, and what they say of themselves; the others say it all already. */
const FRIENDS: ReadonlyArray<{
  name: string;
  link: string;
  logo: string;
  tagline?: string;
}> = [
  {
    name: "Bookkeep Kinsale",
    link: "https://bookkeepkinsale.ie/",
    logo: bookkeepUrl,
  },
  {
    name: "Hegarty Horgan Solicitors",
    link: "https://hegartyhorgan.ie/",
    logo: hegartyUrl,
  },
  {
    name: "Kidz Fun Art",
    link: "https://www.kidzfun.art",
    logo: kidzFunUrl,
    tagline: "Let young imaginations fly",
  },
  {
    name: "Home Dash",
    link: "https://home-dash.app/",
    logo: homeDashUrl,
    tagline: "The home dashboard for your entire family",
  },
];

const CSS = `
.k-hud .k-thanks { position: absolute; display: grid; place-items: center;
  top: max(12px, env(safe-area-inset-top));
  right: calc(max(12px, env(safe-area-inset-right)) + 128px);
  width: 52px; height: 52px; padding: 0; }
.k-thanks img { display: block; width: 36px; height: 36px;
  pointer-events: none; }
/* On a phone held upright the two ends of the row all but meet. */
@media (max-width: 400px) {
  .k-sound { right: calc(max(12px, env(safe-area-inset-right)) + 58px); }
  .k-hud .k-thanks { right: calc(max(12px, env(safe-area-inset-right)) +
    116px); }
}
/* And on the smallest they would, with the way home there too: it goes under
   the settings, and the button for getting off moves over for it. */
@media (max-width: 370px) {
  .k-hud.k-among .k-thanks { right: max(12px, env(safe-area-inset-right));
    top: calc(max(12px, env(safe-area-inset-top)) + 62px); }
  .k-among ~ .k-ride.up { padding-right: 62px; }
}
/* Over the settings button too, which is put on the glass after it. */
.k-thanking { position: absolute; inset: 0; z-index: 1; display: grid;
  place-items: center; grid-template-rows: minmax(0, 1fr); overflow: hidden;
  padding: max(12px, env(safe-area-inset-top)) 12px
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
.k-friends { display: flex; flex-direction: column; gap: 12px; min-height: 0;
  padding: 4px 16px 18px; overflow: hidden auto; touch-action: pan-y;
  overscroll-behavior: contain; -webkit-overflow-scrolling: touch; }
.k-friends a { flex: none; box-sizing: border-box; height: 148px;
  display: flex; align-items: center; justify-content: center; gap: 18px;
  padding: 14px 20px; border-radius: 20px; background: #fff;
  color: inherit; text-decoration: none; font-size: 26px; font-weight: 800;
  box-shadow: 0 0 0 1px rgba(0,20,40,0.08), 0 3px 12px rgba(0,20,40,0.1);
  touch-action: pan-y; -webkit-tap-highlight-color: transparent; }
.k-friends a:active { background: #e6f0fb; }
.k-friends img { display: block; min-width: 0; max-width: 100%;
  max-height: 100%; object-fit: contain; }
.k-friends .named img { width: 92px; height: 92px; flex: none; }
/* As wide as there is room for, so that the two names are one under the other. */
.k-friends .named div { flex: 1; min-width: 0; }
.k-friends p { margin: 6px 0 0; font-size: 16px; line-height: 1.3;
  font-weight: 600; color: #4c6074; }
@media (max-width: 370px) {
  .k-friends .named { font-size: 22px; gap: 14px; padding: 12px 14px; }
  .k-friends .named img { width: 72px; height: 72px; }
  .k-friends .named p { font-size: 15px; }
}
@media (prefers-reduced-motion: reduce) {
  .k-thanking, .k-thanking > div { transition: none !important; }
}
`;

export function buildThanks(host: HTMLElement, hud: HTMLElement): void {
  const sheet = document.createElement("style");
  sheet.textContent = CSS;
  document.head.append(sheet);

  const hands = document.createElement("button");
  hands.type = "button";
  hands.className = "k-thanks ui-interactive";
  hands.setAttribute("aria-label", t("With thanks to"));
  const picture = document.createElement("img");
  picture.src = thanksUrl;
  picture.alt = "";
  picture.draggable = false;
  hands.append(picture);
  tapAnyway(hands);

  const back = document.createElement("div");
  back.className = "k-thanking shut ui-interactive";
  const card = document.createElement("div");
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  card.setAttribute("aria-label", t("With thanks to"));
  const header = document.createElement("header");
  const title = document.createElement("h2");
  title.textContent = t("With thanks to");
  const done = document.createElement("button");
  done.type = "button";
  done.textContent = t("Done");
  header.append(title, done);
  const list = document.createElement("div");
  list.className = "k-friends";
  card.append(header, list);
  back.append(card);

  const fill = (): void => {
    for (const {name, link, logo, tagline} of FRIENDS) {
      const a = document.createElement("a");
      a.href = link;
      // Beside the game and not in place of it, which takes a while to load.
      a.target = "_blank";
      a.rel = "noopener";
      a.draggable = false;
      const img = document.createElement("img");
      img.src = logo;
      img.alt = tagline ? "" : name;
      img.draggable = false;
      a.append(img);
      if (tagline) {
        a.className = "named";
        const words = document.createElement("div");
        const line = document.createElement("p");
        line.textContent = t(tagline);
        words.append(name, line);
        a.append(words);
      }
      list.append(a);
    }
  };

  const show = (open: boolean): void => {
    // Not until somebody looks, so that the town does not wait for them.
    if (open && !list.firstChild) {
      fill();
    }
    // Measured each time, as the hands move when a phone is turned round.
    const {left, top, width, height} = hands.getBoundingClientRect();
    const all = host.getBoundingClientRect();
    const dx = left + width / 2 - all.left - all.width / 2;
    const dy = top + height / 2 - all.top - all.height / 2;
    back.style.setProperty("--dx", `${dx}px`);
    back.style.setProperty("--dy", `${dy}px`);
    if (open) {
      list.scrollTop = 0;
      // So that it sets off from the hands, and not from where it last was.
      void card.offsetWidth;
    }
    back.classList.toggle("shut", !open);
  };
  hands.addEventListener("click", () => show(true));
  done.addEventListener("click", () => show(false));
  back.addEventListener("click", e => {
    if (e.target === back) {
      show(false);
    }
  });
  // It is this that is being pushed about, and not the town behind it.
  for (const kind of ["pointerdown", "wheel"]) {
    back.addEventListener(kind, e => e.stopPropagation(), {passive: true});
  }
  window.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      show(false);
    }
  });

  hud.append(hands);
  host.append(back);
}
