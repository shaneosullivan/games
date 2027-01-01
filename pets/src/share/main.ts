import "./share.css";
import {inKinsale} from "../core/host";
import {lockZoom} from "../core/lockZoom";
import {always, languageButton, t, write, written} from "../core/words";
import {bake} from "./bake";
import {copyLink} from "./copy";
import {NAME_MOST} from "./name";
import {modelOf} from "./remake";
import {saveModel} from "./save";
import {Show} from "./show";

/**
 * The page a link leads to: somebody's dog, going round on a table, next to the
 * photograph they took of it. `?id=` says which.
 *
 * The game opens it as well, in a frame, for whoever has just shared one.
 */
lockZoom();

const app = document.getElementById("app")!;
const id = new URLSearchParams(location.search).get("id") ?? "";
const framed = window.parent !== window;

/** The name of the page. */
let called: [string, string?] = ["Somebody's dog"];
let nameOnTab = "";
const retitle = (): void => {
  const words = t(...called);
  document.title = nameOnTab ? `${nameOnTab} · ${words}` : words;
};

const card = document.createElement("div");
card.className = "card";
card.innerHTML = `
  ${written("h1", "Fetching the dog…")}
  <figure class="hidden"><img alt="${t("The photograph")}" /></figure>`;
const title = card.querySelector("h1")!;
const subtitle = document.createElement("h2");
const figure = card.querySelector("figure")!;
const picture = card.querySelector("img")!;

function play(words: string): void {
  if (!framed) {
    const a = document.createElement("a");
    a.className = "play";
    a.href = "./index.html";
    write(a, words);
    card.append(a);
  }
}

function lost(words: string): void {
  write(title, words);
  figure.remove();
  play("Play Pets");
}

async function open(): Promise<void> {
  if (!/^[a-z0-9]{20}-[a-z0-9]{20}$/.test(id)) {
    lost("There is no dog here.");
    return;
  }
  const from = `/api/dogs/${id}`;
  picture.src = `${from}/photo`;
  picture.onload = () => {
    figure.classList.remove("hidden");
    fit();
  };
  const answer = await fetch(`${from}/model`);
  if (!answer.ok) {
    lost(
      answer.status === 404
        ? "There is no dog here."
        : "The dog would not come. Try again soon!",
    );
    return;
  }
  const model = await modelOf(await answer.arrayBuffer());
  const {breed, called: own} = await show.bring(model);
  // Anybody can send a file, so it is only ever words, and not many.
  const name = String(own ?? "")
    .slice(0, NAME_MOST)
    .trim();
  const kind = framed ? "Your {}!" : "Look at this {}!";
  if (name) {
    title.after(subtitle);
    // Its own name stays as it was written, whatever language the rest is in.
    delete title.dataset.words;
    title.textContent = name;
    write(subtitle, kind, breed);
  } else {
    write(title, kind, breed);
  }
  called = ["A {} from Pets", breed];
  nameOnTab = name;
  retitle();
  card.append(
    // Only the dog, and not where it was being looked at from.
    copyLink(`${location.origin}${location.pathname}?id=${id}`),
    saveModel(name || breed, () => bake(show.stage.renderer, model)),
  );
  play("Make your own dog");
  fit();
}

declare global {
  interface Window {
    /** For driving it from the console, like `game` in the game. */
    show: Show;
  }
}
const show = new Show(app);
window.show = show;
app.append(card);
if (!inKinsale) {
  app.append(languageButton(fit));
}
always(() => {
  retitle();
  fit();
});

/** The dog goes in the middle of whatever the card leaves. */
function fit(): void {
  const box = card.getBoundingClientRect();
  const upright = window.innerWidth < window.innerHeight;
  show.stage.covered.left = upright ? 0 : box.right;
  show.stage.covered.bottom = upright ? window.innerHeight - box.top : 0;
}
window.addEventListener("resize", fit);
open().catch(error => {
  console.warn(error);
  lost("The dog would not come. Try again soon!");
});
