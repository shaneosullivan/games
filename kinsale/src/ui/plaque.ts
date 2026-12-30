import kathleenUrl from "../assets/plaque-kathleen.webp";
import steelUrl from "../assets/plaque-steel.webp";
import {t} from "../core/words";
import type {Reading} from "../world/plaques";
import {buildDialog} from "./dialog";

// What a plaque has to say, once it is tapped: a picture of the real one and
// the story of the place, laid out like a page to read.

interface Post {
  title: string;
  /** One of somebody else's is shown from their own site. */
  picture: string;
  /** Its width over its height. */
  shape: number;
  /** Whether it is there to be read, and so is never made smaller to fit. */
  read?: boolean;
  seen: string;
  credit?: string;
  words: ReadonlyArray<string>;
  /** Where the words are from, and all of them there. */
  from?: {says: string; link: string};
}

const POSTS: Readonly<Record<Reading, Post>> = {
  remembrance: {
    title: "The Garden of Remembrance",
    picture:
      "https://911memorial.org/sites/default/files/blog/images/embed_photo_1.jpg",
    shape: 600 / 663,
    seen: "The black plaque on the red gate of the garden",
    credit: "Picture: 9/11 Memorial & Museum",
    // Our own words. The article is theirs, and is a tap away.
    words: [
      "Kathleen Cait Murphy grew up in Kinsale, and was a nurse in New York for about forty years. She was a friend of Father Mychal Judge, the chaplain of the city's firefighters, and she admired them all.",
      "On the 11th of September 2001, 343 of them died. Kathleen wanted them to be remembered at home too. So in March 2002 this garden was begun, on her own land.",
      "There is a tree here for every one of them, with a name beside it and a small American flag. Up at the top is a stone with the firefighters' badge on it, and their number: 343.",
      "Kathleen died in March 2011. She has a plaque here now as well, and the garden remembers her along with them.",
    ],
    from: {
      says: "This is a short version of an article by Christine Murphy for the 9/11 Memorial & Museum.",
      link: "https://911memorial.org/connect/blog/irish-memorial-honors-firefighters-lost-911",
    },
  },
  steel: {
    title: "Steel from the Twin Towers",
    picture: steelUrl,
    shape: 1179 / 1232,
    read: true,
    seen: "The plaque at the foot of the sculpture. It says who gave the steel, who unveiled it and who made it",
    words: [
      "The rusty piece on top of this stone is real steel from the World Trade Center in New York.",
    ],
  },
  kathleen: {
    title: "Kathleen Murphy",
    picture: kathleenUrl,
    shape: 684 / 724,
    read: true,
    seen: "A blue stone with gold letters and a picture of Kathleen Murphy, who made this garden",
    words: [
      "Kathleen made this garden, and this stone is here to remember her along with the firefighters.",
    ],
  },
};

const CSS = `
.k-post { min-height: 0; padding: 0 22px 22px; overflow: hidden auto;
  touch-action: pan-y; overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch; font-size: 18px; font-weight: 500;
  line-height: 1.5; user-select: none; -webkit-user-select: none; }
.k-thanking > div.k-paper { width: min(600px, 100%); }
.k-post figure { margin: 0 0 16px; }
/* The room it will need, so that the words do not jump when it comes. */
.k-post img { display: block; width: 100%;
  max-height: 62vh; object-fit: contain; border-radius: 16px;
  background: #e4e9ee; }
.k-post img.read { max-height: none; }
.k-post figcaption, .k-post small { display: block; font-size: 14px;
  line-height: 1.4; color: #4c6074; }
.k-post figcaption { margin-top: 6px; }
.k-post p { margin: 0 0 14px; }
.k-post a { display: flex; align-items: center; justify-content: center;
  min-height: 52px; margin-top: 14px; padding: 0 20px; border-radius: 999px;
  color: #fff; background: #1f7ae0; text-decoration: none; font-weight: 700;
  touch-action: pan-y; -webkit-tap-highlight-color: transparent; }
.k-post a:active { background: #155fb3; }
`;

/** What to call when a plaque is tapped. */
export function buildPlaque(host: HTMLElement): (what: Reading) => void {
  const sheet = document.createElement("style");
  sheet.textContent = CSS;
  document.head.append(sheet);
  const {card, title, body, show} = buildDialog(host, "k-post");
  card.classList.add("k-paper");

  const say = (tag: "p" | "small", words: string): HTMLElement => {
    const line = document.createElement(tag);
    line.textContent = t(words);
    return line;
  };
  const whole = (href: string): HTMLElement => {
    const link = document.createElement("a");
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener";
    link.draggable = false;
    link.textContent = t("Read the whole article");
    return link;
  };
  return what => {
    const post = POSTS[what];
    title(t(post.title));
    const figure = document.createElement("figure");
    const img = document.createElement("img");
    img.alt = t(post.seen);
    img.draggable = false;
    // With no way out to the internet there are still the words.
    img.addEventListener("error", () => figure.remove());
    img.style.aspectRatio = `${post.shape}`;
    img.classList.toggle("read", post.read === true);
    img.src = post.picture;
    figure.append(img);
    if (post.credit) {
      const credit = document.createElement("figcaption");
      credit.textContent = t(post.credit);
      figure.append(credit);
    }
    body.replaceChildren(figure, ...post.words.map(words => say("p", words)));
    if (post.from) {
      body.append(say("small", post.from.says), whole(post.from.link));
    }
    show(true);
  };
}
