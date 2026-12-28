import * as THREE from "three";
import {FLY} from "../config";
import type {StickInput} from "../../../shared/touchControls";

/**
 * Looking round the town: a camera you fly like a small, patient drone.
 *
 * The stick moves it over the ground the way it is facing, a drag anywhere
 * else turns its head, a pinch goes nearer or further, and two buttons take it
 * up and down. It goes faster
 * the higher it is, so that a walk along the quay and a sweep out to the
 * forts are both a few seconds on the stick.
 */
export class FlyCamera {
  readonly position = new THREE.Vector3();
  /** Radians anticlockwise from north (looking down -z), and up from level. */
  yaw = 0;
  pitch = 0;
  /** -1, 0 or 1: what the up and down buttons are asking for. */
  lift = 0;

  private readonly velocity = new THREE.Vector3();
  private readonly held = new Set<string>();
  /** The fingers on the glass and not on the stick, in the order they came:
   *  one turns the head, and two pinch. */
  private readonly fingers = new Map<number, {x: number; y: number}>();
  /** While pinching: the way to what is between the fingers, and how far. */
  private pinch: {ray: THREE.Vector3; far: number} | null = null;
  private roll = 0;
  /** The touch that is down, if it might yet be a tap; and the last tap. */
  private pressed: {id: number; x: number; y: number} | null = null;
  private lastTap: {x: number; y: number; t: number} | null = null;
  /** The press that ended a flight, until it is let go. */
  private stopping: number | null = null;
  private swoop: {
    from: THREE.Vector3;
    to: THREE.Vector3;
    target: THREE.Vector3;
    t: number;
    seconds: number;
    rise: number;
    swing: number;
    yaw: number;
    pitch: number;
  } | null = null;

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly stick: StickInput & {
      inZone(x: number, y: number): boolean;
    },
    private readonly groundAt: (x: number, z: number) => number,
    surface: HTMLElement,
  ) {
    surface.addEventListener("pointerdown", this.onDown);
    window.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onUp);
    window.addEventListener("keydown", e => this.held.add(e.key.toLowerCase()));
    window.addEventListener("keyup", e =>
      this.held.delete(e.key.toLowerCase()),
    );
    // Safari would otherwise zoom the page as well.
    document.addEventListener("gesturestart", e => e.preventDefault());
    // A zoom for a mouse. A pinch on a touchpad comes as one of these too,
    // with the control key said to be down.
    surface.addEventListener(
      "wheel",
      e => {
        e.preventDefault();
        if (e.ctrlKey) {
          this.swoop = null;
          this.pinch = this.startPinch(e.clientX, e.clientY);
          this.zoom(Math.exp(-e.deltaY * FLY.pinchPad));
          this.pinch = null;
          return;
        }
        const forward = this.forward(new THREE.Vector3());
        this.position.addScaledVector(
          forward,
          -e.deltaY * 0.004 * this.speed(),
        );
      },
      {passive: false},
    );
  }

  /** Put the camera somewhere, looking from there at a point. */
  lookFrom(
    x: number,
    y: number,
    z: number,
    atX: number,
    atY: number,
    atZ: number,
  ): void {
    this.position.set(x, y, z);
    this.velocity.set(0, 0, 0);
    this.swoop = null;
    const dx = atX - x;
    const dy = atY - y;
    const dz = atZ - z;
    this.yaw = Math.atan2(-dx, -dz);
    this.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }

  update(dt: number): void {
    // A hand on the stick, or a drag, takes the camera back.
    if (
      this.swoop &&
      (Math.hypot(this.stick.x, this.stick.y) > 0.2 || this.lift !== 0)
    ) {
      this.swoop = null;
    }
    if (this.stepSwoop(dt)) {
      this.place();
      return;
    }
    this.roll *= Math.exp(-4 * dt);
    const keys = this.held;
    const lift =
      this.lift +
      (keys.has("e") || keys.has(" ") ? 1 : 0) -
      (keys.has("q") ? 1 : 0);
    const speed = this.speed();
    // The stick's y is positive downward: pulling it back is backwards.
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const fwd = -this.stick.y;
    const side = this.stick.x;
    const want = new THREE.Vector3(
      (-sin * fwd + cos * side) * speed,
      lift * FLY.climb * (speed / FLY.speed),
      (-cos * fwd - sin * side) * speed,
    );
    this.velocity.lerp(want, 1 - Math.exp(-FLY.response * dt));
    this.position.addScaledVector(this.velocity, dt);

    this.place();
  }

  /** Keep above the ground, and put the real camera where this one is. */
  private place(): void {
    const floor =
      Math.max(0, this.groundAt(this.position.x, this.position.z)) +
      FLY.eyeHeight;
    this.position.y = THREE.MathUtils.clamp(
      this.position.y,
      floor,
      FLY.ceiling,
    );

    this.camera.position.copy(this.position);
    this.camera.rotation.set(this.pitch, this.yaw, this.roll, "YXZ");
  }

  private speed(): number {
    const above =
      this.position.y -
      Math.max(0, this.groundAt(this.position.x, this.position.z));
    return Math.min(FLY.maxSpeed, FLY.speed + above * FLY.speedPerMetre);
  }

  private forward(out: THREE.Vector3): THREE.Vector3 {
    return out
      .set(
        -Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        -Math.cos(this.yaw) * Math.cos(this.pitch),
      )
      .normalize();
  }

  private onDown = (e: PointerEvent): void => {
    if (this.swoop) {
      // A press during a flight means stop here. It is not also the first
      // half of a double tap, or a quick second one would set off again.
      this.swoop = null;
      this.velocity.set(0, 0, 0);
      this.lastTap = null;
      this.stopping = e.pointerId;
    }
    const sticks = this.stick.inZone(e.clientX, e.clientY);
    // A mouse has no thumb on the stick: it can double-click anywhere.
    if (
      this.stopping !== e.pointerId &&
      (!sticks || e.pointerType === "mouse")
    ) {
      this.pressed = {id: e.pointerId, x: e.clientX, y: e.clientY};
    }
    if (sticks || this.fingers.size >= 2) {
      return;
    }
    this.fingers.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (this.fingers.size === 2) {
      const [a, b] = [...this.fingers.values()];
      this.pinch = this.startPinch((a.x + b.x) / 2, (a.y + b.y) / 2);
      // Neither of them is a tap now.
      this.pressed = this.lastTap = null;
    }
  };

  private apart(): number {
    const [a, b] = [...this.fingers.values()];
    return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y));
  }

  private startPinch(x: number, y: number): {ray: THREE.Vector3; far: number} {
    const ray = this.rayAt(x, y);
    const far = this.groundAlong(ray) ?? FLY.pinchFurthest;
    return {
      ray,
      far: THREE.MathUtils.clamp(far, FLY.pinchNearest, FLY.pinchFurthest),
    };
  }

  /** Go towards what is being pinched until it looks `by` times as big. */
  private zoom(by: number): void {
    if (!this.pinch) {
      return;
    }
    const {ray, far} = this.pinch;
    const next = Math.max(FLY.pinchNearest, far / by);
    this.position.addScaledVector(ray, far - next);
    this.pinch.far = next;
  }

  private onMove = (e: PointerEvent): void => {
    const finger = this.fingers.get(e.pointerId);
    if (!finger) {
      return;
    }
    if (this.pinch) {
      const before = this.apart();
      finger.x = e.clientX;
      finger.y = e.clientY;
      this.zoom(this.apart() / before);
      return;
    }
    // The town goes with the finger, as a map or a photograph would.
    this.yaw += (e.clientX - finger.x) * FLY.look;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch + (e.clientY - finger.y) * FLY.look,
      -1.45,
      1.2,
    );
    finger.x = e.clientX;
    finger.y = e.clientY;
  };

  private onUp = (e: PointerEvent): void => {
    if (this.fingers.delete(e.pointerId)) {
      // Whichever is left goes back to turning the head.
      this.pinch = null;
    }
    if (e.pointerId === this.stopping) {
      this.stopping = null;
    }
    const tap = this.pressed;
    this.pressed = null;
    if (
      !tap ||
      tap.id !== e.pointerId ||
      Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10
    ) {
      return;
    }
    const last = this.lastTap;
    if (
      last &&
      e.timeStamp - last.t < FLY.doubleTapMs &&
      Math.hypot(e.clientX - last.x, e.clientY - last.y) < FLY.doubleTapPixels
    ) {
      this.lastTap = null;
      this.flyToScreen(e.clientX, e.clientY);
    } else {
      this.lastTap = {x: e.clientX, y: e.clientY, t: e.timeStamp};
    }
  };

  /** The way out from the eye through a spot on the glass. */
  private rayAt(clientX: number, clientY: number): THREE.Vector3 {
    return new THREE.Vector3(
      (clientX / window.innerWidth) * 2 - 1,
      1 - (clientY / window.innerHeight) * 2,
      0.5,
    )
      .unproject(this.camera)
      .sub(this.camera.position)
      .normalize();
  }

  /** How far off the ground is that way, or null for the sky. */
  private groundAlong(ray: THREE.Vector3): number | null {
    // Walk out along the line of sight to where it goes into the ground,
    // or the sea. Longer steps further out, where a miss matters less.
    const at = this.position.clone();
    for (let far = 2; far < 9000; far += Math.max(1.5, far * 0.02)) {
      at.copy(this.position).addScaledVector(ray, far);
      if (at.y <= Math.max(0, this.groundAt(at.x, at.z))) {
        return far;
      }
    }
    return null;
  }

  /** Fly to whatever ground is under a spot on the glass. */
  private flyToScreen(clientX: number, clientY: number): void {
    const ray = this.rayAt(clientX, clientY);
    const far = this.groundAlong(ray);
    if (far === null) {
      return;
    }
    const at = this.position.clone().addScaledVector(ray, far);
    at.y = Math.max(0, this.groundAt(at.x, at.z));
    this.flyTo(at);
  }

  /** Swoop to a place: up and round in an arc, and down to look at it. */
  flyTo(target: THREE.Vector3): void {
    const from = this.position.clone();
    const dx = target.x - from.x;
    const dz = target.z - from.z;
    const dist = Math.hypot(dx, dz) || 1;
    const back = THREE.MathUtils.clamp(
      dist * FLY.swoopStandOff,
      FLY.swoopNearest,
      FLY.swoopFurthest,
    );
    const to = new THREE.Vector3(
      target.x - (dx / dist) * back,
      target.y + back * FLY.swoopLookDown,
      target.z - (dz / dist) * back,
    );
    // Swing out to whichever side the camera is already turned towards.
    const facing = Math.atan2(-dx, -dz);
    const turn = Math.atan2(
      Math.sin(facing - this.yaw),
      Math.cos(facing - this.yaw),
    );
    this.swoop = {
      from,
      to,
      target: target.clone(),
      t: 0,
      seconds: Math.min(
        FLY.swoopLongest,
        FLY.swoopSeconds + (dist / 1000) * FLY.swoopSecondsPerKm,
      ),
      rise: Math.min(FLY.swoopRiseMost, dist * FLY.swoopRise),
      swing: dist * FLY.swoopSwing * (turn < 0 ? 1 : -1),
      yaw: this.yaw,
      pitch: this.pitch,
    };
    this.velocity.set(0, 0, 0);
  }

  /** One step of a flight in progress. False once it is over. */
  private stepSwoop(dt: number): boolean {
    const s = this.swoop;
    if (!s) {
      return false;
    }
    s.t = Math.min(1, s.t + dt / s.seconds);
    // Slow away, quick through the middle, slow to arrive.
    const e = s.t * s.t * s.t * (s.t * (s.t * 6 - 15) + 10);
    const arc = Math.sin(Math.PI * e);
    const dx = s.to.x - s.from.x;
    const dz = s.to.z - s.from.z;
    const len = Math.hypot(dx, dz) || 1;
    this.position.set(
      s.from.x + dx * e + (-dz / len) * s.swing * arc,
      s.from.y + (s.to.y - s.from.y) * e + s.rise * arc,
      s.from.z + dz * e + (dx / len) * s.swing * arc,
    );
    // The head turns to the place early, and stays on it all the way in.
    const lx = s.target.x - this.position.x;
    const ly = s.target.y - this.position.y;
    const lz = s.target.z - this.position.z;
    const wantYaw = Math.atan2(-lx, -lz);
    const wantPitch = Math.atan2(ly, Math.hypot(lx, lz));
    const look = Math.min(1, s.t * 2.2);
    const k = look * look * (3 - 2 * look);
    const before = this.yaw;
    this.yaw =
      s.yaw +
      Math.atan2(Math.sin(wantYaw - s.yaw), Math.cos(wantYaw - s.yaw)) * k;
    this.pitch = s.pitch + (wantPitch - s.pitch) * k;
    // Lean into the turn, as anything that flies does.
    const rate =
      Math.atan2(Math.sin(this.yaw - before), Math.cos(this.yaw - before)) /
      Math.max(dt, 1e-3);
    this.roll +=
      (THREE.MathUtils.clamp(rate * FLY.bank, -FLY.bankMost, FLY.bankMost) -
        this.roll) *
      (1 - Math.exp(-4 * dt));
    if (s.t >= 1) {
      this.swoop = null;
    }
    return true;
  }
}
