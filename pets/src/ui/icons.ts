/**
 * The tools, cut out of coloured paper: flat colours, one side in the light
 * and one in the shade, and no outlines.
 *
 * Whatever a tool works with is at its left end, because the same picture
 * follows the finger about with that end on the dog.
 */
const svg = (inside: string, box = "0 0 100 100"): string =>
  `<svg viewBox="${box}" aria-hidden="true">${inside}</svg>`;

export const css = (hex: number): string =>
  `#${hex.toString(16).padStart(6, "0")}`;

/** The same colour in the shade. */
const shade = (hex: number, by = 0.8): string => {
  const c = [16, 8, 0].map(s => Math.round(((hex >> s) & 255) * by));
  return `rgb(${c.join(",")})`;
};

const hand = svg(`
  <path fill="#ffd2ae" d="M22 52V24a7 7 0 0 1 14 0v20V14a7 7 0 0 1 14 0v30V18a7 7 0 0 1 14 0v28V30a7 7 0 0 1 14 0v32c0 20-12 32-29 32-13 0-19-6-26-17L9 58c-5-8 5-15 11-8z"/>
  <path fill="#f3b78e" d="M64 46V30a7 7 0 0 1 14 0v32c0 20-12 32-29 32 10-6 17-20 15-48z"/>`);

const brush = svg(`
  <path fill="#7a4a2a" d="M56 60l8-8 28 27a9 9 0 0 1-13 13z"/>
  <path fill="#5f381f" d="M60 64l4-4 28 27a9 9 0 0 1-13 5z"/>
  <g stroke="#f7f1e6" stroke-width="3.4" stroke-linecap="round">
    <path d="M14 40L6 48M21 47l-8 8M28 54l-8 8M35 61l-8 8M42 68l-8 8M49 75l-8 8"/></g>
  <rect x="2" y="30" width="66" height="25" rx="12" transform="rotate(45 35 42)" fill="#ff7bab"/>
  <path d="M22 18l40 40a12 12 0 0 1-3 12L14 25a12 12 0 0 1 8-7z" fill="#ff9cc1"/>`);

const scissors = svg(`
  <path fill="#dfe6ea" d="M4 6c10 2 40 26 56 50l-8 7C32 48 10 22 4 6z"/>
  <path fill="#aab6bd" d="M2 34c14-2 46 8 64 22l-5 9C40 62 14 50 2 34z"/>
  <circle cx="54" cy="55" r="3.6" fill="#66737b"/>
  <g fill="none" stroke-width="8.5"><ellipse cx="78" cy="60" rx="13" ry="10" transform="rotate(20 78 60)" stroke="#e5222e"/>
  <ellipse cx="64" cy="80" rx="10" ry="13" transform="rotate(-25 64 80)" stroke="#c01722"/></g>`);

const shaver = svg(`<g transform="rotate(-38 50 50)">
  <path fill="#1f2226" d="M34 2h32v9H34z"/>
  <path stroke="#888f96" stroke-width="1.6" d="M37 1v9M41 1v9M45 1v9M49 1v9M53 1v9M57 1v9M61 1v9M64 1v9"/>
  <path fill="#4a4f55" d="M32 11h36v62a18 20 0 0 1-36 0z"/>
  <path fill="#383c41" d="M50 11h18v62a18 20 0 0 1-18 20z"/>
  <path fill="#6d747b" d="M32 11h36c0 14-8 19-18 19s-18-5-18-19z"/>
  <rect x="46" y="42" width="8" height="22" rx="2" fill="#7d858d"/>
  <rect x="42" y="80" width="16" height="4" rx="2" fill="#c8e34b"/></g>`);

const dryer = svg(`
  <path fill="#b9c0c5" d="M50 54h18l4 34a8 8 0 0 1-16 3z"/>
  <path fill="#dfe4e7" d="M50 54h9l6 41a8 8 0 0 1-9-4z"/>
  <path fill="#e9edf0" d="M8 22l44-7a24 24 0 1 1 8 47L8 50z"/>
  <path fill="#c3cacf" d="M8 40l72 8a24 24 0 0 1-20 14L8 50z"/>
  <rect x="2" y="20" width="9" height="32" rx="3" fill="#8d969c"/>
  <circle cx="63" cy="38" r="13" fill="#8d969c"/><circle cx="63" cy="38" r="10" fill="#dfe4e7"/>
  <path stroke="#555d63" stroke-width="2.4" d="M56 34h14M55 38h16M56 42h14"/>
  <rect x="60" y="68" width="6" height="11" rx="2" fill="#e5222e"/>`);

const grow = svg(`
  <circle cx="80" cy="24" r="17" fill="#7fbf4d"/><path fill="#a3d977" d="M80 7a17 17 0 0 0-12 29C72 24 78 16 92 12a17 17 0 0 0-12-5z"/>
  <path fill="#ffc42e" d="M58 19l10 5-10 6z"/>
  <path fill="#454a50" d="M22 17h38v8H48v14h-9V25H22z"/><rect x="29" y="38" width="29" height="7" rx="2" fill="#5d646b"/>
  <rect x="16" y="45" width="55" height="51" rx="5" fill="#e5f4f8"/>
  <path fill="#d5e34d" d="M21 60c9-6 15 5 25 0s15-4 20 0v31H21z"/>
  <path fill="#b9ca2f" d="M44 61c8-4 16-4 22-1v31H44z"/>
  <path fill="#fff" d="M43 66l3.6 7.6 8.4 1-6.2 5.6 1.7 8.2-7.5-4.2-7.4 4.2 1.6-8.2-6.2-5.6 8.4-1z"/>`);

const shampoo = svg(`
  <path fill="#ff7bab" d="M20 14h28a5 5 0 0 1 0 9H36v13H27V23h-7z"/>
  <rect x="22" y="34" width="20" height="8" fill="#fff"/>
  <rect x="12" y="41" width="52" height="55" rx="12" fill="#58c3f3"/>
  <path fill="#35a5dc" d="M40 41h12a12 12 0 0 1 12 12v31a12 12 0 0 1-12 12H40z"/>
  <rect x="18" y="54" width="40" height="28" rx="6" fill="#fff"/>
  <g fill="#35a5dc"><ellipse cx="38" cy="73" rx="8" ry="6"/><circle cx="28" cy="66" r="3.3"/><circle cx="34.5" cy="61" r="3.3"/><circle cx="42" cy="61" r="3.3"/><circle cx="48.5" cy="66" r="3.3"/></g>
  <g fill="#e8f9ff"><circle cx="78" cy="38" r="10"/><circle cx="88" cy="56" r="6"/><circle cx="75" cy="58" r="4"/></g>`);

const bubbles = svg(`
  <g transform="rotate(-52 58 56)">
    <rect x="46" y="2" width="22" height="18" rx="5" fill="#ffd23f"/>
    <path fill="#ff8ac0" d="M46 18h22v8c12 5 16 12 16 24v34a11 11 0 0 1-11 11H41a11 11 0 0 1-11-11V50c0-12 4-19 16-24z"/>
    <path fill="#e56aa6" d="M60 18h8v8c12 5 16 12 16 24v34a11 11 0 0 1-11 11h-9q8-4 8-14V52c0-16-12-14-12-34z"/>
    <rect x="34" y="50" width="42" height="30" rx="7" fill="#fff"/>
    <g fill="#7fd6f7"><circle cx="46" cy="68" r="7"/><circle cx="61" cy="61" r="6"/><circle cx="63" cy="73" r="4"/></g>
  </g>
  <g fill="#fff" fill-opacity=".45" stroke="#fff" stroke-width="3"><circle cx="16" cy="60" r="9"/><circle cx="29" cy="78" r="6"/><circle cx="11" cy="84" r="7"/></g>`);
const scrub = svg(`
  <path fill="none" stroke="#2f8fe0" stroke-width="11" d="M22 48C22 8 78 8 78 48"/>
  <path fill="none" stroke="#1f6fbd" stroke-width="11" d="M50 18C68 18 78 28 78 48"/>
  <rect x="8" y="44" width="84" height="19" rx="9" fill="#e6a35b"/>
  <path fill="#c4803b" d="M8 54h84a9 9 0 0 1-9 9H17a9 9 0 0 1-9-9z"/>
  <g stroke="#fff" stroke-width="6" stroke-linecap="round"><path d="M18 66l-3 18M29 66l-2 20M40 66v21M51 66v21M62 66v21M73 66l2 20M83 66l3 18"/></g>
  <g fill="#fff" fill-opacity=".6" stroke="#fff" stroke-width="2"><circle cx="10" cy="92" r="6"/><circle cx="90" cy="91" r="7"/><circle cx="76" cy="95" r="4"/></g>`);
const bucket = svg(`
  <path fill="none" stroke="#c4ccd2" stroke-width="6" d="M14 36C16 4 84 4 86 36"/>
  <path fill="#f0232b" d="M12 36h76l-9 52a9 9 0 0 1-9 8H30a9 9 0 0 1-9-8z"/>
  <path fill="#bd1720" d="M58 36h30l-9 52a9 9 0 0 1-9 8H50q8-24 8-60z"/>
  <path fill="#ffcb3d" d="M15 54h70l-2 11H17z"/>
  <ellipse cx="50" cy="36" rx="38" ry="12" fill="#ff6a6f"/><ellipse cx="50" cy="37" rx="32" ry="9" fill="#58c9f5"/>
  <path fill="#c9f2ff" d="M28 36q8-6 18-5-8 2-12 6z"/>
  <path fill="#58c9f5" d="M66 40h12v14a6 6 0 0 1-12 0z"/>`);
const shower = svg(`
  <path fill="none" stroke="#c4ccd2" stroke-width="11" stroke-linecap="round" d="M40 32c18-12 42-4 44 20v36"/>
  <path fill="none" stroke="#98a3ab" stroke-width="4" d="M80 52v38"/>
  <path fill="#e2e8ec" d="M16 54c-3-19 12-33 32-26l4 6z"/><path fill="#aab6bd" d="M12 56L52 32l4 7-40 24z"/>
  <g stroke="#7fdcfb" stroke-width="4.5" stroke-linecap="round"><path d="M20 68l-6 11M32 62l-3 12M44 55l0 12M54 48l3 12M24 86l-4 9M38 81l-1 11M52 73l2 11"/></g>`);

/** A can of dye. */
const can = (body: string, dark: string, spot: string): string =>
  svg(
    `<rect x="24" y="0" width="12" height="12" rx="2" fill="#fff"/>
     <path fill="#c9d1d6" d="M30 10h0c14 0 22 6 23 15H7c1-9 9-15 23-15z"/><path fill="#a5afb6" d="M30 10c14 0 22 6 23 15H30z"/>
     <rect x="5" y="25" width="50" height="72" rx="3" fill="${body}"/>
     <path fill="${dark}" d="M30 25h22a3 3 0 0 1 3 3v66a3 3 0 0 1-3 3H30z"/>${spot}
     <rect x="3" y="23" width="54" height="5" rx="2" fill="#8d979e"/><rect x="3" y="93" width="54" height="5" rx="2" fill="#8d979e"/>`,
    "0 0 60 100",
  );

export const dyeCan = (hex: number): string =>
  can(
    css(hex),
    shade(hex),
    `<circle cx="30" cy="60" r="13" fill="${hex === 0xffffff ? "#d5dde2" : shade(hex, 0.62)}"/>`,
  );

/** Whatever colour the dog was born, with a paw on it to say so. */
export const ownCan = (hex: number): string =>
  can(
    css(hex),
    shade(hex),
    `<g fill="#fff" stroke="#5d1f69" stroke-width="2"><ellipse cx="30" cy="68" rx="12" ry="10"/><circle cx="14" cy="55" r="5.5"/><circle cx="24" cy="46" r="5.5"/><circle cx="36" cy="46" r="5.5"/><circle cx="46" cy="55" r="5.5"/></g>`,
  );

export function patternCan(id: string, hex: number): string {
  const white = hex === 0xffffff ? "#8d979e" : "#fff";
  if (id === "rainbow") {
    const bands = ["f0232b", "ff7a12", "ffd90f", "2fb83a", "1f7cf2", "a23be0"];
    return can(
      "#fff",
      "#fff",
      bands
        .map(
          (c, i) =>
            `<rect x="5" y="${28 + i * 11}" width="50" height="11.2" fill="#${c}"/>`,
        )
        .join("") + `<circle cx="30" cy="61" r="11" fill="#fff"/>`,
    );
  }
  const marks: Record<string, string> = {
    spots: `<g fill="${white}"><circle cx="17" cy="40" r="6"/><circle cx="43" cy="40" r="6"/><circle cx="30" cy="60" r="6"/><circle cx="17" cy="80" r="6"/><circle cx="43" cy="80" r="6"/></g>`,
    waves: [40, 53, 66, 79]
      .map(
        y =>
          `<path fill="none" stroke="${white}" stroke-width="4" d="M9 ${y}q5-7 10.5 0t10.5 0t10.5 0t10.5 0"/>`,
      )
      .join(""),
    zigzag: [42, 57, 72, 87]
      .map(
        y =>
          `<path fill="none" stroke="${white}" stroke-width="4" d="M9 ${y}l7-9 7 9 7-9 7 9 7-9 7 9"/>`,
      )
      .join(""),
  };
  return can(css(hex), shade(hex), marks[id]);
}

export const TOOL_ICONS = {
  hand,
  brush,
  scissors,
  shaver,
  dryer,
  grow,
  shampoo,
  bubbles,
  scrub,
  bucket,
  shower,
};

/** Little pictures of the things to wear, in whatever colour they are. */
export function wearIcon(id: string, hex: number): string {
  const a = css(hex);
  const b = shade(hex);
  const eye = (shape: string): string =>
    `<g fill="#9fe6fb" stroke="${a}" stroke-width="7">${shape}</g><path fill="none" stroke="${a}" stroke-width="6" d="M44 46q6-7 12 0M8 42L2 34M92 42l6-8"/>`;
  const star = (x: number): string =>
    `<path stroke-linejoin="round" d="M${x} 26l6.5 14 15 1.5-11.5 10 3.5 15L${x} 58.5 ${x - 13.5} 66.500l3.5-15-11.5-10 15-1.500z"/>`;
  const love = (x: number): string =>
    `<path stroke-linejoin="round" d="M${x} 70C${x - 30} 50 ${x - 20} 26 ${x} 40C${x + 20} 26 ${x + 30} 50 ${x} 70z"/>`;
  const all: Record<string, string> = {
    bow: `<path fill="${a}" d="M50 50L12 26q-8 24 0 50zM50 50l38-24q8 24 0 50z"/><path fill="${b}" d="M50 50L12 76q-3-9-4-20zM50 50l38 26q3-9 4-20z"/><rect x="40" y="38" width="20" height="24" rx="7" fill="${b}"/>`,
    flowers: [
      [16, 58],
      [33, 44],
      [50, 39],
      [67, 44],
      [84, 58],
    ]
      .map(([x, y], i) => {
        const c = i % 2 ? "#fff" : a;
        return (
          [0, 72, 144, 216, 288]
            .map(
              t =>
                `<circle cx="${(x + 7 * Math.sin((t * Math.PI) / 180)).toFixed(1)}" cy="${(y - 7 * Math.cos((t * Math.PI) / 180)).toFixed(1)}" r="6" fill="${c}"/>`,
            )
            .join("") + `<circle cx="${x}" cy="${y}" r="4.5" fill="#ffd23f"/>`
        );
      })
      .join(""),
    party: `<path fill="${a}" d="M50 12l28 74q-28 10-56 0z"/><path fill="#fff" d="M42 33l22 16 4 10-31-14zM31 62l45 20 2 4q-6 2-12 3L27 71z"/><circle cx="50" cy="12" r="9" fill="#ffd23f"/>`,
    crown: `<path fill="${a}" d="M12 78V30l20 20 18-30 18 30 20-20v48z"/><path fill="${b}" d="M12 66h76v14H12z"/><circle cx="50" cy="73" r="5" fill="#f0232b"/><circle cx="28" cy="73" r="4" fill="#7fdcfb"/><circle cx="72" cy="73" r="4" fill="#7fdcfb"/>`,
    alien: `<path fill="none" stroke="${b}" stroke-width="9" stroke-linecap="round" d="M20 90q0-34 30-34t30 34"/><path fill="none" stroke="#dfe7ee" stroke-width="5" stroke-linecap="round" d="M34 58L24 34M66 58l10-24"/><circle cx="22" cy="24" r="17" fill="${a}"/><circle cx="78" cy="24" r="17" fill="${a}"/><circle cx="22" cy="24" r="9" fill="#fff"/><circle cx="78" cy="24" r="9" fill="#fff"/><circle cx="22" cy="25" r="4.5" fill="#1d1a22"/><circle cx="78" cy="25" r="4.5" fill="#1d1a22"/>`,
    bunny: `<path fill="none" stroke="#ff8fc0" stroke-width="9" stroke-linecap="round" d="M20 92q0-30 30-30t30 30"/><ellipse cx="33" cy="36" rx="13" ry="32" fill="${a}" transform="rotate(-10 33 36)"/><ellipse cx="67" cy="36" rx="13" ry="32" fill="${a}" transform="rotate(10 67 36)"/><ellipse cx="33" cy="38" rx="6" ry="22" fill="#ff9cc4" transform="rotate(-10 33 38)"/><ellipse cx="67" cy="38" rx="6" ry="22" fill="#ff9cc4" transform="rotate(10 67 38)"/>`,
    kitty: `<path fill="none" stroke="${b}" stroke-width="9" stroke-linecap="round" d="M18 88q0-36 32-36t32 36"/><path fill="${a}" d="M12 62L18 14l32 36zM88 62l-6-48-32 36z"/><path fill="#ff9cc4" d="M21 50l3-20 14 16zM79 50l-3-20-14 16z"/>`,
    cowboy: `<path fill="${b}" d="M2 56q14 24 48 24t48-24q-10 8-24 8H26Q12 64 2 56z"/><path fill="${a}" d="M24 64c2-24 8-40 16-40 4 0 6 4 10 4s6-4 10-4c8 0 14 16 16 40q-26 8-52 0z"/><path fill="#fff" d="M25 56q25 8 50 0l1 8q-26 8-52 0z"/>`,
    wizard: `<ellipse cx="50" cy="80" rx="46" ry="11" fill="${b}"/><path fill="${a}" d="M60 6L26 78q24 9 48 0L64 34z"/><path fill="#ffd23f" d="M48 40l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z"/>`,
    round: eye(
      `<circle cx="27" cy="50" r="18"/><circle cx="73" cy="50" r="18"/>`,
    ),
    stars: eye(star(27) + star(73)),
    hearts: eye(love(27) + love(73)),
    tag: `<path fill="none" stroke="${a}" stroke-width="17" d="M12 20q4 32 38 32t38-32"/><path fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="5 5" d="M12 20q4 32 38 32t38-32"/><circle cx="50" cy="63" r="5" fill="none" stroke="#c98d10" stroke-width="3"/><path fill="#ffcb3d" d="M36 74h28v13H36z"/><g fill="#ffcb3d"><circle cx="34" cy="74" r="8"/><circle cx="34" cy="87" r="8"/><circle cx="66" cy="74" r="8"/><circle cx="66" cy="87" r="8"/></g>`,
    collar: `<path fill="none" stroke="${a}" stroke-width="12" d="M14 30q4 34 36 34t36-34"/><circle cx="50" cy="74" r="13" fill="#ffcb3d"/><path fill="#c98d10" d="M38 74h24v4H38z"/><circle cx="50" cy="82" r="3.5" fill="#7a5200"/>`,
    bandana: `<path fill="${a}" d="M10 26q40 16 80 0L52 86q-3 4-6 0z"/><path fill="${b}" d="M10 26q40 16 80 0l-5 10q-35 13-70 0z"/><g fill="#fff"><circle cx="38" cy="50" r="4"/><circle cx="60" cy="50" r="4"/><circle cx="49" cy="66" r="4"/></g>`,
    bowtie: `<path fill="${a}" d="M50 50L10 30v40zM50 50l40-20v40z"/><path fill="${b}" d="M50 50L10 70V56zM50 50l40 20V56z"/><rect x="42" y="40" width="16" height="20" rx="5" fill="${b}"/>`,
    pearls: Array.from({length: 11}, (_, i) => {
      const t = (i / 10) * Math.PI;
      return `<circle cx="${(50 - 38 * Math.cos(t)).toFixed(1)}" cy="${(28 + 42 * Math.sin(t)).toFixed(1)}" r="8" fill="${i % 2 ? b : a}"/>`;
    }).join(""),
    cape: `<path fill="${a}" d="M32 16h36l22 70q-20-8-28 2-12-10-24 0-8-10-28-2z"/><path fill="${b}" d="M50 16h18l22 70q-20-8-28 2-6-6-12-6z"/><circle cx="50" cy="18" r="7" fill="#ffd23f"/>`,
    wings: `<path fill="${a}" d="M46 54C40 20 14 10 6 22s4 34 18 34C12 60 16 82 28 80s18-14 18-26z"/><path fill="${b}" d="M54 54c6-34 32-44 40-32s-4 34-18 34c12 4 8 26-4 24S54 66 54 54z"/>`,
    tutu: `<path fill="${b}" d="M34 24h32l4 14H30z"/><path fill="${a}" d="M30 36h40l28 34q-8 12-16 2-8 12-16 2-8 12-16 2-8 10-16-2-8 10-16-2-8 10-16-2z"/><path stroke="#fff" stroke-width="2.5" opacity=".6" d="M38 38L24 70M50 38v34M62 38l14 32"/>`,
    ribbon: `<path fill="${a}" d="M50 36L18 16q-8 18 0 38zM50 36l32-20q8 18 0 38z"/><path fill="${b}" d="M46 42L30 90l12-6 10-40zM54 42l16 48-12-6-8-40z"/><circle cx="50" cy="37" r="9" fill="${b}"/>`,
    boots: `<path fill="${a}" d="M12 24h24v34q14 2 14 16v6H12zM56 24h24v34q14 2 14 16v6H56z"/><path fill="${b}" d="M10 78h42v8H10zM54 78h42v8H54zM10 20h28v9H10zM54 20h28v9H54z"/>`,
  };
  return svg(all[id]);
}

const line = (d: string): string =>
  svg(
    `<path fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`,
  );
/** A dog from the side, to stand for how big one is. */
const DOG =
  "M8 34c6 2 10 6 14 12h30l10-22 6-10 6 9 16 5c2 8-2 13-10 13h-6l-4 14v33H59V68H34v20H23V62c-4-4-6-9-7-14-5-3-8-8-8-14z";
export const dogMark = svg(`<path fill="currentColor" d="${DOG}"/>`);

export const GLYPH = {
  size: svg(
    `<path fill="#fff" d="${DOG}" transform="translate(4 -10)"/><path fill="#ffd12e" stroke="#a800b5" stroke-width="12" paint-order="stroke" stroke-linejoin="round" d="${DOG}" transform="translate(-6 40) scale(.62)"/>`,
  ),
  home: svg(`<path fill="#fff" d="M50 14l40 36H79v36H59V62H41v24H21V50H10z"/>`),
  // A door, and the way out of it.
  leave: line("M56 16H22v68h34M44 50h42M70 34l16 16-16 16"),
  undo: line("M36 20L16 40l20 20M18 40h40a20 20 0 0 1 0 40H38"),
  again: line("M78 34A32 32 0 1 0 82 56M80 14v22H58"),
  left: line("M20 52a32 18 0 1 0 30-20M52 14L32 32l20 18"),
  right: line("M80 52a32 18 0 1 1-30-20M48 14l20 18-20 18"),
  above: line(
    "M50 12v38M34 35l16 16 16-16M16 72a34 14 0 1 0 68 0 34 14 0 1 0-68 0",
  ),
  zoom: line(
    "M66 66l20 20M44 14a30 30 0 1 1 0 60 30 30 0 0 1 0-60M32 44h24M44 32v24",
  ),
  shut: line("M26 26l48 48M74 26L26 74"),
  back: line("M60 20L30 50l30 30"),
  on: line("M40 20l30 30-30 30"),
  bin: line("M20 30h60M40 28V16h20v12M28 32l5 52h34l5-52M43 48v20M57 48v20"),
  star: svg(
    `<path fill="#ffd12e" stroke="#ffd12e" stroke-width="8" stroke-linejoin="round" d="M50 14l11 24 26 3-19 18 5 26-23-13-23 13 5-26-19-18 26-3z"/>`,
  ),
  gallery: svg(
    `<path fill="#fff" d="M50 8l24 20h14v58H12V28h14zm0 11L39 28h22z"/><path fill="#6fd6f9" d="M21 37h58v40H21z"/><g fill="#a800b5"><ellipse cx="50" cy="64" rx="12" ry="9"/><circle cx="35" cy="54" r="5"/><circle cx="45" cy="47" r="5"/><circle cx="56" cy="47" r="5"/><circle cx="66" cy="54" r="5"/></g>`,
  ),
  camera: svg(
    `<path fill="#fff" d="M10 32h18l8-12h28l8 12h18v50H10z"/><circle cx="50" cy="56" r="17" fill="#a800b5"/><circle cx="50" cy="56" r="9" fill="#fff"/>`,
  ),
};

/** Things to eat. */
export const TREAT_ICONS = {
  biscuit: svg(`<g transform="rotate(-24 50 50)">
    <g fill="#e8b068"><circle cx="22" cy="40" r="14"/><circle cx="22" cy="60" r="14"/><circle cx="78" cy="40" r="14"/><circle cx="78" cy="60" r="14"/><path d="M22 38h56v24H22z"/></g>
    <path fill="#c98b41" d="M22 54h56a14 14 0 1 1-13 12H35a14 14 0 1 1-13-12z"/>
    <g fill="#9c6227"><circle cx="38" cy="47" r="2.6"/><circle cx="50" cy="47" r="2.6"/><circle cx="62" cy="47" r="2.6"/></g></g>`),
  sausage: svg(`
    <path d="M20 40c12 30 48 30 60 0" fill="none" stroke="#c4532f" stroke-width="25" stroke-linecap="round"/>
    <path d="M22 50c14 24 44 24 57-1" fill="none" stroke="#9c3c1d" stroke-width="9" stroke-linecap="round"/>
    <path d="M32 47l6 7M47 52v9M62 53l6-7" stroke="#ffb27d" stroke-width="4" stroke-linecap="round"/>`),
  carrot: svg(`<g transform="rotate(38 50 50)">
    <path fill="#4fae3c" d="M48 30C34 20 36 8 40 4c4 6 6 8 8 12 0-8 2-12 4-15 3 5 4 9 3 15 3-4 6-6 10-8 1 8-3 16-11 22z"/>
    <path fill="#ff8a1f" d="M34 38c0-14 32-14 32 0 0 20-10 46-16 58-6-12-16-38-16-58z"/>
    <path fill="#e0700c" d="M52 27c8 1 14 4 14 11 0 20-10 46-16 58 4-20 8-46 2-69z"/>
    <path d="M36 46h11M55 58h8M42 68h8" stroke="#c95f05" stroke-width="3" stroke-linecap="round"/></g>`),
  cheese: svg(`
    <path fill="#ffe07a" d="M8 48L72 18c12 4 20 14 20 30z"/><path fill="#ffc62e" d="M8 48h84v32H8z"/>
    <g fill="#e0a21c"><circle cx="30" cy="64" r="7"/><circle cx="58" cy="70" r="5"/><circle cx="74" cy="58" r="6"/><ellipse cx="66" cy="36" rx="7" ry="4"/></g>`),
  apple: svg(`
    <path fill="#e5222e" d="M50 32c10-9 36-6 36 20 0 22-16 40-26 40-4 0-6-2-10-2s-6 2-10 2c-10 0-26-18-26-40 0-26 26-29 36-20z"/>
    <path fill="#c01722" d="M70 27c10 3 16 11 16 25 0 22-16 40-26 40-4 0-6-2-10-2 22-6 34-36 20-63z"/>
    <path d="M50 32c0-10 2-16 6-22" stroke="#6b4323" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path fill="#4fae3c" d="M56 20c6-12 18-14 26-10-4 10-14 16-26 10z"/>`),
  pupcake: svg(`
    <path fill="#5cc4e8" d="M22 56h56l-9 36H31z"/><path fill="#3aa3c9" d="M56 56h22l-9 36H54zM34 56h7l3 36h-7z"/>
    <path fill="#ff9cc1" d="M18 58c-6-12 4-20 12-20 0-14 12-20 20-20s20 6 20 20c8 0 18 8 12 20z"/>
    <path fill="#f27aa8" d="M62 21c5 3 8 9 8 17 8 0 18 8 12 20H58c12-8 12-24 4-37z"/>
    <g fill="#e8b068"><circle cx="38" cy="14" r="6"/><circle cx="38" cy="22" r="6"/><circle cx="62" cy="14" r="6"/><circle cx="62" cy="22" r="6"/><path d="M38 13h24v10H38z"/></g>`),
} as const;
