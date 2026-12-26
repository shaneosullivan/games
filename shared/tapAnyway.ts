/**
 * Lets a button be pressed while another finger is already down.
 *
 * A browser only makes a click out of the first finger on the glass. So with a
 * thumb on the stick, which is where a thumb always is, the home button and the
 * sound button did nothing at all.
 */
export function tapAnyway(el: HTMLElement): void {
  el.addEventListener("pointerup", event => {
    // The first finger makes a click by itself.
    if (event.isPrimary) {
      return;
    }
    const {left, right, top, bottom} = el.getBoundingClientRect();
    const {clientX: x, clientY: y} = event;
    if (x >= left && x <= right && y >= top && y <= bottom) {
      el.click();
    }
  });
}
