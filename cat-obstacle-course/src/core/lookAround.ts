import {CAMERA} from "../config";

/**
 * Drag on the glass to walk the camera round the cat.
 *
 * It takes any finger nobody else has: the stick marks the ones it takes by
 * preventing their default, and buttons are marked in the page. So this has to
 * be made *after* the stick, and hear about each finger second.
 */
export class LookAround {
  /** Radians round the cat from straight behind it, and up from level. */
  yaw = 0;
  pitch: number = CAMERA.pitch;
  enabled = false;

  private finger: number | null = null;
  private lastX = 0;
  private lastY = 0;

  constructor() {
    window.addEventListener("pointerdown", this.onDown);
    window.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onUp);
  }

  reset(): void {
    this.yaw = 0;
    this.pitch = CAMERA.pitch;
  }

  private onDown = (e: PointerEvent): void => {
    const button = (e.target as HTMLElement)?.closest?.(".ui-interactive");
    if (!this.enabled || this.finger !== null || e.defaultPrevented || button) {
      return;
    }
    this.finger = e.pointerId;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
  };

  private onMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.finger) {
      return;
    }
    // The room follows the finger, as if it were being pulled round by hand.
    this.yaw -= (e.clientX - this.lastX) * CAMERA.drag;
    this.pitch = Math.max(
      CAMERA.lowest,
      Math.min(
        CAMERA.highest,
        this.pitch + (e.clientY - this.lastY) * CAMERA.drag,
      ),
    );
    this.lastX = e.clientX;
    this.lastY = e.clientY;
  };

  private onUp = (e: PointerEvent): void => {
    if (e.pointerId === this.finger) {
      this.finger = null;
    }
  };
}
