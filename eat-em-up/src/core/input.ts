const RADIUS = 68;
const DEADZONE = 0.08;

/**
 * The bee game's floating thumbstick, which the plan asks for by name: the
 * base is planted wherever the finger lands rather than living in a fixed
 * corner, so a child never has to find a control before they can move.
 *
 * Tracks a single pointerId, so a second finger on the glass can't steal the
 * stick out from under the first. WASD and the arrow keys work too, purely so
 * the game can be driven on a laptop while it is being built.
 */
export class Joystick {
  /** -1..1 in screen axes. y is positive downward, i.e. "pull back". */
  x = 0;
  y = 0;
  /** 0..1 */
  magnitude = 0;

  private able = true;

  /** The ending takes the controls away, so the transformation plays out. */
  get enabled(): boolean {
    return this.able;
  }

  set enabled(able: boolean) {
    this.able = able;
    this.rest();
  }

  /**
   * Waits in the corner between touches, where it can be seen.
   *
   * It used to be invisible until the glass was touched, and a child who had
   * just come from the cat, whose stick is always there, took it for a game
   * with no controls. A finger can still land anywhere: it jumps to it.
   */
  private rest(): void {
    if (this.docked) {
      return;
    }
    this.root.classList.remove("active");
    this.root.classList.toggle("resting", this.able);
    this.root.style.transform = "";
  }

  /**
   * Docked: the base sits in a fixed spot at the bottom left and is always on
   * screen, instead of being planted invisibly wherever a finger lands.
   *
   * Crawling is better served by the floating stick — a child never has to
   * find a control before they can move. Flying is different: it is paired
   * with the altitude slider in the opposite corner, and a visible direction
   * control next to a visible height control is the pair that reads as "these
   * are the two things you can do".
   */
  private docked = false;

  private pointerId: number | null = null;
  private baseX = 0;
  private baseY = 0;
  private readonly keys = new Set<string>();

  private readonly root: HTMLDivElement;
  private readonly knob: HTMLDivElement;

  constructor(host: HTMLElement) {
    this.root = document.createElement("div");
    this.root.className = "stick";
    const ring = document.createElement("div");
    ring.className = "stick-ring";
    this.knob = document.createElement("div");
    this.knob.className = "stick-knob";
    this.root.append(ring, this.knob);
    host.appendChild(this.root);

    window.addEventListener("pointerdown", this.onDown, {passive: false});
    window.addEventListener("pointermove", this.onMove, {passive: false});
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onUp);
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKey);
    // A keydown whose keyup never arrives — because focus moved elsewhere
    // mid-press — would otherwise leave the caterpillar crawling on its own.
    window.addEventListener("blur", this.release);
  }

  private onDown = (e: PointerEvent): void => {
    if (!this.enabled || this.pointerId !== null) {
      return;
    }
    // Taps on a button belong to the button, not to the stick.
    if ((e.target as HTMLElement)?.closest?.(".ui-interactive")) {
      return;
    }

    if (this.docked) {
      // The base does not move, so a touch has to land on the stick to count.
      // Without that, a tap anywhere on screen would peg the knob at full
      // deflection in whatever direction that happened to be.
      const centre = this.dockedCentre();
      if (
        Math.hypot(e.clientX - centre.x, e.clientY - centre.y) >
        RADIUS * 1.6
      ) {
        return;
      }
      e.preventDefault();
      this.pointerId = e.pointerId;
      this.baseX = centre.x;
      this.baseY = centre.y;
      this.setKnob(0, 0);
      return;
    }

    e.preventDefault();
    this.pointerId = e.pointerId;
    this.baseX = e.clientX;
    this.baseY = e.clientY;
    this.root.style.transform = `translate(${this.baseX}px, ${this.baseY}px)`;
    this.root.classList.remove("resting");
    this.root.classList.add("active");
    this.setKnob(0, 0);
  };

  /** Where the docked base actually sits, read off the layout so the number
   *  lives in the stylesheet rather than in two places. */
  private dockedCentre(): {x: number; y: number} {
    const r = this.root.getBoundingClientRect();
    return {x: r.left, y: r.top};
  }

  /** Plants the stick in its fixed corner and leaves it on screen. */
  setDocked(docked: boolean): void {
    this.docked = docked;
    this.release();
    // The floating stick positions itself with an inline transform, which
    // would otherwise beat the stylesheet's placement of the docked one.
    this.root.style.transform = "";
    this.root.classList.toggle("docked", docked);
    this.root.classList.toggle("resting", !docked && this.able);
  }

  private onMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) {
      return;
    }
    e.preventDefault();
    let dx = e.clientX - this.baseX;
    let dy = e.clientY - this.baseY;
    const dist = Math.hypot(dx, dy);
    if (dist > RADIUS) {
      dx = (dx / dist) * RADIUS;
      dy = (dy / dist) * RADIUS;
    }
    this.setKnob(dx, dy);

    let nx = dx / RADIUS;
    let ny = dy / RADIUS;
    const mag = Math.min(1, Math.hypot(nx, ny));
    if (mag < DEADZONE) {
      this.x = this.y = this.magnitude = 0;
      return;
    }
    // Rescaled past the deadzone, so the first pixel that responds still moves
    // you gently rather than jumping to a third of full speed.
    const scaled = (mag - DEADZONE) / (1 - DEADZONE);
    nx = (nx / mag) * scaled;
    ny = (ny / mag) * scaled;
    this.x = nx;
    this.y = ny;
    this.magnitude = scaled;
  };

  private onUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) {
      return;
    }
    this.pointerId = null;
    // A docked stick stays put; a floating one goes back to its corner.
    this.rest();
    this.setKnob(0, 0);
    this.x = this.y = this.magnitude = 0;
  };

  private setKnob(dx: number, dy: number): void {
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  /**
   * Drops every held input. Used by the ending when it takes the controls
   * away, and on losing focus with a key still down.
   *
   * An arrow property rather than a method, because it is handed straight to
   * addEventListener and would otherwise lose its `this`.
   */
  release = (): void => {
    this.pointerId = null;
    this.keys.clear();
    this.rest();
    this.setKnob(0, 0);
    this.x = this.y = this.magnitude = 0;
  };

  private onKey = (e: KeyboardEvent): void => {
    if (!this.enabled) {
      return;
    }
    const k = e.key.toLowerCase();
    const known = [
      "w",
      "a",
      "s",
      "d",
      "arrowup",
      "arrowdown",
      "arrowleft",
      "arrowright",
    ];
    if (!known.includes(k)) {
      return;
    }
    e.preventDefault();
    if (e.type === "keydown") {
      this.keys.add(k);
    } else {
      this.keys.delete(k);
    }

    // A finger already on the glass wins; the keys are the fallback.
    if (this.pointerId !== null) {
      return;
    }
    const kx =
      (this.keys.has("d") || this.keys.has("arrowright") ? 1 : 0) -
      (this.keys.has("a") || this.keys.has("arrowleft") ? 1 : 0);
    const ky =
      (this.keys.has("s") || this.keys.has("arrowdown") ? 1 : 0) -
      (this.keys.has("w") || this.keys.has("arrowup") ? 1 : 0);
    const mag = Math.hypot(kx, ky);
    if (mag === 0) {
      this.x = this.y = this.magnitude = 0;
    } else {
      this.x = kx / mag;
      this.y = ky / mag;
      this.magnitude = 1;
    }
  };
}
