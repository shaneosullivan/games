import angry from "../assets/sounds/angry.mp3";
import bark from "../assets/sounds/bark.mp3";
import meow from "../assets/sounds/meow.mp3";
import meow2 from "../assets/sounds/meow2.mp3";
import meow3 from "../assets/sounds/meow3.mp3";
import meow4 from "../assets/sounds/meow4.mp3";
import meow5 from "../assets/sounds/meow5.mp3";

/**
 * The cat and the dog, as recorded by the family. Each was cut down to the
 * noise itself and made as loud as the others; the first meow was then drawn
 * out to twice as long without making it any lower.
 *
 * They are inside the page, not beside it: small enough, and then there is no
 * such thing as a cat that has not arrived yet. vite.config.ts does that, and
 * hands each over as base64.
 */
const CLIPS = {angry, bark, meow, meow2, meow3, meow4, meow5} as const;

export type Clip = keyof typeof CLIPS;

/** Fills up in a moment. Unpacked before anybody has touched anything, which
 *  a context for playing would not allow but one for working things out does:
 *  otherwise the first meow of all would be missed. */
export function record(): ReadonlyMap<Clip, AudioBuffer> {
  const ready = new Map<Clip, AudioBuffer>();
  const Ctor =
    window.OfflineAudioContext ??
    (window as {webkitOfflineAudioContext?: typeof OfflineAudioContext})
      .webkitOfflineAudioContext;
  if (!Ctor) {
    return ready;
  }
  const ctx = new Ctor(1, 1, 44100);
  for (const [name, packed] of Object.entries(CLIPS)) {
    const bytes = Uint8Array.from(atob(packed), c => c.charCodeAt(0));
    // Told what to do rather than waited for, as old Safari knows no other way.
    void ctx.decodeAudioData(
      bytes.buffer,
      sound => ready.set(name as Clip, sound),
      () => console.warn(`could not unpack the ${name}`),
    );
  }
  return ready;
}
