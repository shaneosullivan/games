// What is left on the glass in the go-kart or a rally car. The thanks, the
// settings and the places to go are for somebody on foot, and are put away
// until they get out; what is to do with the car has the top row instead, or on
// a narrow phone that and the one under it.

const CSS = `
.k-driving { --home: 0px; --top: calc(env(safe-area-inset-top) + 12px);
  --left: max(12px, env(safe-area-inset-left));
  --right: max(12px, env(safe-area-inset-right)); }
.k-driving:has(.k-among) { --home: 62px; }
.k-driving .k-hud .k-thanks, .k-driving .k-cog,
.k-driving .k-hud .k-toggle { display: none; }
.k-driving .k-hud .k-map-button { left: calc(var(--left) + var(--home)); }
.k-driving .k-ride.up { top: var(--top); right: auto; padding: 0;
  left: calc(var(--left) + var(--home) + 62px); }
.k-driving .k-ride.up button { min-height: 52px; }
.k-driving .k-sound { right: var(--right); }
.k-driving:not(.k-racing) .k-car-sounds { top: var(--top);
  right: calc(var(--right) + 60px); }
.k-driving .k-readout { left: calc(var(--left) + var(--home) + 190px); }
/* In a race the clock is up there, and the notes are under it. */
.k-driving.k-racing .k-cockpit { top: calc(var(--top) + 146px); }
@media (min-width: 640px) {
  .k-driving:not(.k-racing) .k-karting .k-cockpit { top: var(--top);
    min-height: 52px; padding: 0 22px; font-size: 18px; }
}
@media (max-width: 770px), (max-height: 480px) {
  .k-driving .k-readout { top: calc(var(--top) + 62px); left: var(--left); }
}
@media (max-width: 560px) {
  .k-driving:not(.k-racing) .k-car-sounds { top: calc(var(--top) + 62px);
    right: var(--right); }
  .k-driving:not(.k-racing) .k-karting .k-cockpit { margin: 0; left: auto;
    top: calc(var(--top) + 62px); right: calc(var(--right) + 122px);
    min-height: 52px; padding: 0 18px; font-size: 17px; }
}
@media (max-height: 480px) {
  .k-driving .k-map { left: calc(var(--left) + var(--home) + 190px); }
  .k-driving.k-racing .k-cockpit { top: calc(var(--top) + 116px); }
}
`;

/** Told every frame whether they are in one. */
export function buildDriving(host: HTMLElement): (on: boolean) => void {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  return on => {
    host.classList.toggle("k-driving", on);
  };
}
