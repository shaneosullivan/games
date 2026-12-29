import {t} from "../core/words";

// What is said when the town cannot be shown. Without it there is only a
// picture of the Earth that never gets any nearer.

const CSS = `
.k-trouble { position: fixed; inset: 0; z-index: 80; display: flex;
  flex-direction: column; align-items: center; justify-content: center;
  gap: 18px; padding: 28px; box-sizing: border-box; text-align: center;
  background: #12344d; color: #fff; font: 500 20px/1.4 system-ui, sans-serif; }
.k-trouble h1 { margin: 0; font-size: 30px; line-height: 1.2; }
.k-trouble p { margin: 0; max-width: 26em; }
.k-trouble button { margin-top: 10px; min-height: 60px; padding: 0 34px;
  border: 0; border-radius: 999px; background: #ffd257; color: #20303c;
  font: 700 22px/1 system-ui, sans-serif; }
`;

export type Trouble = "cannot" | "download" | "stopped" | "other";

const SAYS: Record<Trouble, readonly [string, string, string]> = {
  cannot: [
    "Kinsale can't be shown here",
    "It needs a newer browser or a newer device. You could try another one.",
    "Try again",
  ],
  download: [
    "Kinsale didn't arrive",
    "Check that you are on the internet, and try again.",
    "Try again",
  ],
  stopped: [
    "Kinsale had to stop",
    "It was too much for this device just now. Closing other apps can help.",
    "Go back in",
  ],
  other: [
    "Something went wrong",
    "Kinsale couldn't be opened this time.",
    "Try again",
  ],
};

/** Covers everything with what is the matter, and a way to have another go. */
export function sayTrouble(which: Trouble): void {
  if (document.querySelector(".k-trouble")) {
    return;
  }
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  const root = document.createElement("div");
  root.className = "k-trouble ui-interactive";
  root.setAttribute("role", "alert");
  const [title, why, again] = SAYS[which];
  const h1 = document.createElement("h1");
  h1.textContent = t(title);
  const p = document.createElement("p");
  p.textContent = t(why);
  const button = document.createElement("button");
  button.textContent = t(again);
  button.addEventListener("click", () => location.reload());
  root.append(h1, p, button);
  document.body.appendChild(root);
}
