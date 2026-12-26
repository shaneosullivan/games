import {name, write} from "../core/words";

/** The old way, for where the new one is not allowed. */
function byHand(input: HTMLInputElement): boolean {
  input.focus();
  input.setSelectionRange(0, input.value.length);
  const did = document.execCommand("copy");
  input.blur();
  return did;
}

/** A link, and a button that copies it. The link lights up from one end to the
 *  other, as if a finger had been drawn along it, and turns into "Copied!". */
export function copyLink(url: string): HTMLElement {
  const root = document.createElement("div");
  root.className = "copy";
  const line = document.createElement("div");
  line.className = "line";
  const input = document.createElement("input");
  input.readOnly = true;
  input.value = url;
  name(input, "The link to this dog");
  const sweep = document.createElement("i");
  const word = document.createElement("b");
  write(word, "Copied!");
  word.setAttribute("role", "status");
  line.append(input, sweep, word);
  const press = document.createElement("button");
  write(press, "Copy link");
  press.addEventListener("click", async () => {
    let did = true;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      did = byHand(input);
    }
    write(word, did ? "Copied!" : "Hold the link to copy it");
    root.classList.remove("done");
    // So that it starts again from the beginning, if it is pressed again.
    void root.offsetWidth;
    root.classList.add("done");
  });
  word.addEventListener("animationend", () => root.classList.remove("done"));
  root.append(line, press);
  return root;
}
