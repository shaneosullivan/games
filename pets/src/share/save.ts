import {write} from "../core/words";

const KIND = "model/gltf-binary";

/** What it is called, as far as a file can be. */
function fileName(called: string): string {
  const safe = called
    .replace(/[^\p{L}\p{N} _-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");
  return `${safe || "dog"}.glb`;
}

/** An iPad keeps files through its share sheet; anything else downloads them.
 *  Answers whether it could: a tablet only opens the sheet straight after a tap,
 *  and making the file can take longer than it allows. */
async function hand(file: File): Promise<boolean> {
  const touch = matchMedia("(pointer: coarse)").matches;
  if (touch && navigator.canShare?.({files: [file]})) {
    try {
      await navigator.share({files: [file]});
    } catch (error) {
      return (error as Error).name === "AbortError";
    }
    return true;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}

/** Saves the dog as a model that other apps can open. It is made when it is
 *  first asked for, and kept in case it is asked for again. */
export function saveModel(
  called: string,
  make: () => Promise<ArrayBuffer>,
): HTMLButtonElement {
  const b = document.createElement("button");
  b.className = "save";
  write(b, "Download 3D dog");
  let file: File | null = null;
  b.addEventListener("click", async () => {
    if (b.disabled) {
      return;
    }
    b.disabled = true;
    try {
      if (!file) {
        write(b, "Wrapping up your dog…");
        // Long enough for that to be on the screen before the hard work.
        await new Promise(done => setTimeout(done, 60));
        file = new File([await make()], fileName(called), {type: KIND});
      }
      write(b, (await hand(file)) ? "Download 3D dog" : "Ready! Tap to save");
    } catch (error) {
      console.warn(error);
      write(b, "Try again");
    }
    b.disabled = false;
  });
  return b;
}
