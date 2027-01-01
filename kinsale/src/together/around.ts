import {TOGETHER} from "../config";
import {codeIn, isCode, neighbours} from "./party";
import {tidyName} from "./names";

// Who near by has invited people, without anybody having to read out a code. A
// browser may not look for other devices by itself, so this asks the server who
// else is on the internet from the same place: see api/_nearby.js. With no
// server, or no answer, there is always the code.
//
// From the same place can still be a stranger, where many homes share the one
// address. Chofter Games is only for children, so there each of them is tried
// first, and only who is in the house is shown. Kinsale's own site is for anybody,
// and shows them all.

export interface Host {
  code: string;
  name: string;
}

/** On the site that is strictly for children. */
export const FOR_CHILDREN = location.hostname === "games.chofter.com";

/** Straight to Kinsale's own site from the other games' one, which would only
 *  pass it on: the server goes by where it is asked from. */
const API = FOR_CHILDREN
  ? "https://www.kinsale.app/api/kinsale/nearby"
  : "/api/kinsale/nearby";

async function ask(what: object): Promise<Array<Host>> {
  const answer = await fetch(API, {
    method: "POST",
    // As plain text, which one site may send another without asking first.
    headers: {"content-type": "text/plain"},
    body: JSON.stringify(what),
    signal: AbortSignal.timeout(TOGETHER.patience * 1000),
  });
  if (!answer.ok) {
    throw new Error(`nobody could be looked for: ${answer.status}`);
  }
  const {people} = await answer.json();
  return (Array.isArray(people) ? people : [])
    .map(one => ({
      code: codeIn(String(one?.code)),
      name: tidyName(one?.name),
    }))
    .filter(one => isCode(one.code) && one.name);
}

/** Keeps whoever invites on the list for as long as there is room for more. */
export class Listed {
  private code = "";
  private name = "";
  private timer = 0;

  constructor() {
    // Closing the page is going too, and there is no time to wait for an answer.
    window.addEventListener("pagehide", () => {
      if (this.code) {
        navigator.sendBeacon?.(
          API,
          new Blob([JSON.stringify({code: this.code, gone: true})], {
            type: "text/plain",
          }),
        );
      }
    });
  }

  /** As that, or not at all for null. */
  as(host: Host | null): void {
    const {code = "", name = ""} = host ?? {};
    if (code === this.code && name === this.name) {
      return;
    }
    if (this.code && this.code !== code) {
      void ask({code: this.code, gone: true}).catch(() => {});
    }
    this.code = code;
    this.name = name;
    window.clearInterval(this.timer);
    if (code) {
      const tell = (): void => {
        // They can still be found by the code.
        void ask({code, name}).catch(() => {});
      };
      tell();
      this.timer = window.setInterval(tell, TOGETHER.tells * 1000);
    }
  }
}

/** Asks who there is every few seconds, for as long as somebody is looking. */
export class Lookout {
  private timer = 0;
  private go = 0;
  private readonly house = neighbours();
  /** What came of trying each, by their code: that they are near, or when to try
   *  again, by `performance.now()`. It is Infinity while that goes on. */
  private readonly tried = new Map<string, true | number>();

  /** `found` is given null if it cannot be asked; and whether there are some that
   *  are still being tried. */
  constructor(
    private readonly found: (who: Array<Host> | null, more: boolean) => void,
    /** Only those who are in the house. */
    private readonly sifts = FOR_CHILDREN,
  ) {}

  /** Tries those that there is no telling about yet, and shows the rest. */
  private sift(who: Array<Host>, go: number): void {
    const {tried} = this;
    const show = (): void => {
      if (go === this.go) {
        this.found(
          who.filter(({code}) => tried.get(code) === true),
          who.some(({code}) => tried.get(code) === Infinity),
        );
      }
    };
    for (const {code} of who) {
      const was = tried.get(code) ?? 0;
      if (was !== true && performance.now() >= was) {
        tried.set(code, Infinity);
        void this.house.has(code).then(near => {
          if (go === this.go) {
            const again = performance.now() + TOGETHER.near.again * 1000;
            tried.set(code, near || again);
            show();
          }
        });
      }
    }
    show();
  }

  look(on: boolean): void {
    if (on === (this.timer !== 0)) {
      return;
    }
    window.clearInterval(this.timer);
    this.timer = 0;
    const go = ++this.go;
    if (!on) {
      // By the next time they may be somewhere else.
      this.tried.clear();
      this.house.close();
      return;
    }
    const look = async (): Promise<void> => {
      const who = await ask({}).catch(() => null);
      if (go !== this.go) {
        return;
      }
      if (who && this.sifts) {
        this.sift(who, go);
      } else {
        this.found(who, false);
      }
    };
    this.timer = window.setInterval(() => void look(), TOGETHER.asks * 1000);
    void look();
  }
}
