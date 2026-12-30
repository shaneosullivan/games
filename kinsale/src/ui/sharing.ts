import {t} from "../core/words";

/** Puts the picture where it can be pasted from, or failing that where it can be
 *  held down and saved: over what is told, and in place of `instead`, which says
 *  the same and would leave no room for it. */
export async function share(
  picture: Promise<Blob>,
  told: HTMLElement,
  instead: HTMLElement,
): Promise<void> {
  try {
    // The promise and not the picture: Safari wants to be asked at once.
    await navigator.clipboard.write([
      new ClipboardItem({"image/png": picture}),
    ]);
    told.textContent = t("Picture copied! Now paste it anywhere to share it.");
  } catch {
    try {
      const shot = document.createElement("img");
      shot.src = URL.createObjectURL(await picture);
      shot.alt = "";
      told.parentElement?.querySelector("img")?.remove();
      told.before(shot);
      instead.hidden = true;
      told.textContent = t("Hold your finger on the picture to copy it.");
    } catch {
      told.textContent = t("The picture could not be made.");
    }
  }
}
