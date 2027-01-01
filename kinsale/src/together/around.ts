import {TOGETHER} from "../config";
import {codeIn, isCode} from "./party";
import {tidyName} from "./names";

// Who near by has invited people, without anybody having to read out a code. A
// browser may not look for other devices by itself, so this asks the server who
// else is on the internet from the same place: see api/_nearby.js. With no
// server, or no answer, there is always the code.

export interface Host {
  code: string;
  name: string;
}

/** Straight to Kinsale's own site from the other games' one, which would only
 *  pass it on: the server goes by where it is asked from. */
const API =
  location.hostname === "games.chofter.com"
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

  /** `found` is given null if it cannot be asked. */
  constructor(private readonly found: (who: Array<Host> | null) => void) {}

  look(on: boolean): void {
    if (on === (this.timer !== 0)) {
      return;
    }
    window.clearInterval(this.timer);
    this.timer = 0;
    const go = ++this.go;
    if (!on) {
      return;
    }
    const look = async (): Promise<void> => {
      const who = await ask({}).catch(() => null);
      if (go === this.go) {
        this.found(who);
      }
    };
    this.timer = window.setInterval(() => void look(), TOGETHER.asks * 1000);
    void look();
  }
}
