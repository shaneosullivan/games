import "./share.css";
import {lockZoom} from "../core/lockZoom";
import {copyLink} from "./copy";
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

const card = document.createElement("div");
card.className = "card";
card.innerHTML = `
  <h1>Fetching the dog…</h1>
  <figure class="hidden"><img alt="The photograph" /></figure>`;
const title = card.querySelector("h1")!;
const figure = card.querySelector("figure")!;
const picture = card.querySelector("img")!;

function play(words: string): void {
  if (!framed) {
    const a = document.createElement("a");
    a.className = "play";
    a.href = "./index.html";
    a.textContent = words;
    card.append(a);
  }
}

function lost(words: string): void {
  title.textContent = words;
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
  const {breed} = await show.bring(await answer.arrayBuffer());
  title.textContent = framed ? `Your ${breed}!` : `Look at this ${breed}!`;
  document.title = `A ${breed} from Pets`;
  card.append(copyLink(location.href));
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

/** The dog goes in the middle of whatever the card leaves. */
function fit(): void {
  const box = card.getBoundingClientRect();
  const upright = window.innerWidth < window.innerHeight;
  show.stage.covered.left = upright ? 0 : box.right;
  show.stage.covered.bottom = upright ? window.innerHeight - box.top : 0;
}
window.addEventListener("resize", fit);
fit();
open().catch(error => {
  console.warn(error);
  lost("The dog would not come. Try again soon!");
});
