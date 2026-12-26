/**
 * Which language the writing is in, and the looking up of it.
 *
 * Every game goes by the flag that was chosen on the front page, and there is
 * one way of keeping that and one way of asking for it, so it is here. The
 * words themselves stay with the game that says them, in its own `korean.ts`:
 * the English is what the code says, and is what the Korean is looked up by.
 */
export type Language = "en" | "ko";

/** Also in site/build.mjs, which cannot import this. */
export const KEPT = "chofter.language";

/** What was chosen, or whatever the tablet itself is in until something is. */
export function keptLanguage(): Language {
  let was: string | null = null;
  try {
    was = localStorage.getItem(KEPT);
  } catch {
    // Not allowed to keep anything. It is asked for afresh each time.
  }
  return (was ?? navigator.language).startsWith("ko") ? "ko" : "en";
}

/** What every game has on it, so that it is only put into Korean once. */
const FURNITURE: Readonly<Record<string, string>> = {
  "Chofter Games": "Chofter 게임",
  "Back to Chofter Games": "Chofter 게임으로 돌아가기",
  "Turn the sound on": "소리 켜기",
  "Turn the sound off": "소리 끄기",
  "Play again": "다시 하기",
};

/** The same as a game's own `t`, for the widgets in here, whose words are the
 *  same whichever game they are in. */
export const furniture = (english: string): string =>
  keptLanguage() === "ko" ? (FURNITURE[english] ?? english) : english;

/** Says something in the language that is on. Each `{}` in it is where the
 *  next of `values` goes, as it is; or `{2}`, the second, where Korean has them
 *  the other way round. */
export type Say = (
  english: string,
  ...values: ReadonlyArray<string | number>
) => string;

/**
 * For a game to make its own `t` with, once, as it starts. The language cannot
 * be changed from inside a game (Pets has a way of its own), so nothing has to
 * be written twice.
 */
export function wordsIn(korean: Readonly<Record<string, string>>): Say {
  const language = keptLanguage();
  document.documentElement.lang = language;
  if (language === "ko") {
    // Korean breaks between words, not in the middle of one.
    document.documentElement.style.wordBreak = "keep-all";
  }
  const t: Say = (english, ...values) => {
    let next = 0;
    const said =
      language === "ko"
        ? (korean[english] ?? FURNITURE[english] ?? english)
        : english;
    return said.replace(/\{(\d?)\}/g, (_, nth) =>
      String(values[nth ? nth - 1 : next++] ?? ""),
    );
  };
  document.title = t(document.title);
  return t;
}
