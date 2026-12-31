import thanksUrl from "../assets/thanks.png";
import bookkeepUrl from "../assets/thanks/bookkeep-kinsale.png";
import hegartyUrl from "../assets/thanks/hegarty-horgan.png";
import homeDashUrl from "../assets/thanks/home-dash.png";
import kidzFunUrl from "../assets/thanks/kidz-fun-art.png";
import {t} from "../core/words";
import {buildDialog} from "./dialog";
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

/** Whose measurements the hills and streets are made from, in the words that
 *  their licences ask for. So they are not put into other words, or another
 *  language. */
const SURVEYS = [
  "Contains Irish Public Sector Data (Geological Survey Ireland & the Office of Public Works) licensed under a Creative Commons Attribution 4.0 International (CC BY 4.0) licence.",
  "Copernicus DEM: © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved.",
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
.k-friends .survey { margin: 0 6px; font-size: 13px; }
@media (max-width: 370px) {
  .k-friends .named { font-size: 22px; gap: 14px; padding: 12px 14px; }
  .k-friends .named img { width: 72px; height: 72px; }
  .k-friends .named p { font-size: 15px; }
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

  const {title, body: list, show} = buildDialog(host, "k-friends");
  title(t("With thanks to"));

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
    for (const words of [t("The shape of the ground"), ...SURVEYS]) {
      const line = document.createElement("p");
      line.className = "survey";
      line.textContent = words;
      list.append(line);
    }
  };

  hands.addEventListener("click", () => {
    // Not until somebody looks, so that the town does not wait for them.
    if (!list.firstChild) {
      fill();
    }
    show(true, hands);
  });

  hud.append(hands);
}
