/** What a browser that has it calls it. TypeScript does not know of it yet. */
type Movable = ArrayBuffer & {transfer?: (bytes: number) => ArrayBuffer};

/**
 * Gives the memory of big lists of numbers back at once.
 *
 * Forgetting one is not enough. A browser is in no hurry to tidy up, and at the
 * end of loading it still had 140 MB of lists that nothing would ever look at
 * again, which is what closes the page on a phone. Moving a list into one of no
 * length leaves nothing to tidy. **It is empty from then on**, and so is
 * anything else that looks at the same memory: so only for what nobody has.
 *
 * An older browser cannot, and tidies up when it likes, as it always did.
 */
export function letGo(...lists: ReadonlyArray<ArrayBufferView>): void {
  for (const {buffer} of lists) {
    // One that has gone already has no length, and cannot go again.
    if (buffer.byteLength) {
      (buffer as Movable).transfer?.(0);
    }
  }
}
