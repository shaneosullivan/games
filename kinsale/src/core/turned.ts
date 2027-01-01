// An iPad that is turned on its side while the game is put away, or while a
// picture is taken of the screen, does not always tell the page. It goes on
// being laid out for an iPad stood up: a quarter of the screen is black, and
// the stick and the buttons are off the bottom of it where no thumb can get at
// them. Everything the page can ask about its own size is wrong in the same
// way then, so it is held up against the screen, which does know.

export interface Size {
  wide: number;
  tall: number;
}

/** How big the page ought to be if it is still laid out for the screen as it
 *  was before it was turned; or null if there is nothing wrong. */
export function outOfDate(page: Size): Size | null {
  const lying = onItsSide();
  if (lying === null || navigator.maxTouchPoints === 0) {
    return null;
  }
  // Some turn these two round with the screen, and an iPad does not.
  const long = Math.max(screen.width, screen.height);
  const short = Math.min(screen.width, screen.height);
  const wide = lying ? long : short;
  const tall = lying ? short : long;
  // A window beside another may be any shape: but not exactly as wide as the
  // screen would be the other way up, and too big for it as it is.
  const turned = Math.abs(page.wide - tall) <= 1;
  if (!turned || (page.wide <= wide + 1 && page.tall <= tall + 1)) {
    return null;
  }
  // The bar with the clock in it is as high whichever way up an iPad is. An
  // iPhone on its side has none.
  const clockless = lying && /iPhone|iPod/.test(navigator.userAgent);
  const bar = clockless ? 0 : Math.max(0, wide - page.tall);
  return {wide, tall: tall - bar};
}

function onItsSide(): boolean | null {
  const type = screen.orientation?.type;
  if (type) {
    return type.startsWith("landscape");
  }
  const angle = (window as {orientation?: number}).orientation;
  return angle === undefined ? null : Math.abs(angle) === 90;
}

const AGAIN = ", maximum-scale=1";

/** Has the page laid out afresh, which it is when it is told how wide it is to
 *  be, even if that is what it was told before. */
export function layOutAgain(): void {
  const meta = document.querySelector<HTMLMetaElement>("meta[name=viewport]");
  if (meta) {
    const content = meta.content.replace(AGAIN, "");
    meta.content = content + AGAIN;
    requestAnimationFrame(() => {
      meta.content = content;
    });
  }
}
