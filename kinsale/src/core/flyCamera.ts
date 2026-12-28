import * as THREE from "three";
import {BUMP, FLY, VIEW} from "../config";
import {Glider, Solids} from "../world/solids";
import type {StickInput} from "../../../shared/touchControls";

/** A flight to a place that was tapped. */
interface Swoop {
  from: THREE.Vector3;
  to: THREE.Vector3;
  target: THREE.Vector3;
  t: number;
  seconds: number;
  rise: number;
  swing: number;
  yaw: number;
  pitch: number;
  /** How far above its path it has to be at each part of the way, to be
   *  over the roofs. */
  over: Float32Array;
  /** How much of the first of those it has climbed, from 0 to 1. */
  lifted: number;
  /** It is already going fast when it starts: see `comeIn`. */
  falling: boolean;
}

/**
 * Looking round the town: a camera you fly like a small, patient drone.
 *
 * The stick moves it over the ground the way it is facing, a drag anywhere
 * else turns its head, a pinch goes nearer or further, and two buttons take it
 * up and down. With a mouse, a drag with Shift held slides it over the ground
 * instead of turning it. It goes faster the higher it is, so that a walk along the quay and a sweep out to the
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
  /** Where it was last known to be clear of everything. */
  private readonly was = new THREE.Vector3();
  private readonly glider: Glider;
  private readonly held = new Set<string>();
  /** The fingers on the glass and not on the stick, in the order they came:
   *  one turns the head, and two pinch. */
  private readonly fingers = new Map<number, {x: number; y: number}>();
  /** While pinching: the way to what is between the fingers, and how far. */
  private pinch: {ray: THREE.Vector3; far: number} | null = null;
  /** While dragging with Shift held: how far off the thing taken hold of is. */
  private grabbed: number | null = null;
  private roll = 0;
  /** The touch that is down, if it might yet be a tap; and the last tap. */
  private pressed: {id: number; x: number; y: number} | null = null;
  private lastTap: {x: number; y: number; t: number} | null = null;
  /** The press that ended a flight, until it is let go. */
  private stopping: number | null = null;
  private swoop: Swoop | null = null;

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly stick: StickInput & {
      inZone(x: number, y: number): boolean;
    },
    private readonly groundAt: (x: number, z: number) => number,
    private readonly solids: Solids,
    surface: HTMLElement,
  ) {
    this.glider = new Glider(solids);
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
    this.glider.settle(this.position, this.radius());
    this.was.copy(this.position);
  }

  /** How near it may come to a wall. */
  private radius(at = this.position): number {
    const above = at.y - Math.max(0, this.groundAt(at.x, at.z));
    const near = VIEW.near + Math.max(0, above) * VIEW.nearPerMetre;
    return Math.max(BUMP.closest, near * BUMP.clear);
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
      this.was.copy(this.position);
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
    // What a pinch or a wheel has done since the last time, and then the stick.
    const by = this.position.clone().sub(this.was);
    this.position.copy(this.was);
    if (by.lengthSq() > 0) {
      this.glider.move(this.position, by, this.radius(), false, 0);
    }
    by.copy(this.velocity).multiplyScalar(dt);
    this.glider.move(this.position, by, this.radius(), true, dt);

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
    this.was.copy(this.position);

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
    if (e.pointerType === "mouse" && e.shiftKey) {
      this.pan(finger, e);
      finger.x = e.clientX;
      finger.y = e.clientY;
      return;
    }
    this.grabbed = null;
    // The town goes with a finger, as a photograph would, both ways. With a
    // mouse only sideways: up and down the view does, so drag up to look up.
    const down = e.pointerType === "mouse" ? -1 : 1;
    this.yaw += (e.clientX - finger.x) * FLY.look;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch + down * (e.clientY - finger.y) * FLY.look,
      -1.45,
      1.2,
    );
    finger.x = e.clientX;
    finger.y = e.clientY;
  };

  /** Slide over the ground, never up or down, so that what the mouse took
   *  hold of stays under it. Shift may go down or up in the middle of a drag:
   *  each time it goes down is a new hold. */
  private pan(
    from: {x: number; y: number},
    to: {clientX: number; clientY: number},
  ): void {
    this.grabbed ??= this.startPinch(from.x, from.y).far;
    const tall = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const metres = (this.grabbed * tall) / window.innerHeight;
    // Ground seen at a slant is squashed: a pixel up the screen is more of it
    // than a pixel across. Seen edge on it would be no end of it.
    const slant = Math.max(FLY.panSlant, Math.abs(Math.sin(this.pitch)));
    const side = -(to.clientX - from.x) * metres;
    const ahead = ((to.clientY - from.y) * metres) / slant;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    this.position.x += cos * side - sin * ahead;
    this.position.z += -sin * side - cos * ahead;
  }

  private onUp = (e: PointerEvent): void => {
    this.grabbed = null;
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

  /** The top of whatever is at a spot: a roof, the ground or the sea. */
  private surfaceAt(x: number, z: number): number {
    return Math.max(0, this.groundAt(x, z), this.solids.topNear(x, z, 0.01));
  }

  /** How far off the ground or a roof is that way, or null for the sky. */
  private groundAlong(ray: THREE.Vector3): number | null {
    // Walk out along the line of sight to where it goes into the ground,
    // or the sea. Longer steps further out, where a miss matters less.
    const at = this.position.clone();
    for (let far = 2; far < 9000; far += Math.max(1.5, far * 0.02)) {
      at.copy(this.position).addScaledVector(ray, far);
      if (at.y <= this.surfaceAt(at.x, at.z)) {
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
    this.flyTo(at);
  }

  /**
   * Come to where it is now, looking at `target`, out of the sky: from
   * `back` metres behind and `high` up, facing north and down. A hand on the
   * stick or the glass stops it like any other flight.
   */
  comeIn(
    target: THREE.Vector3,
    from: {
      back: number;
      high: number;
      pitch: number;
      swing: number;
      seconds: number;
    },
  ): void {
    const to = this.position.clone();
    const away = to.clone().sub(target).setY(0).normalize();
    this.position.addScaledVector(away, from.back).setY(from.high);
    this.yaw = 0;
    this.pitch = from.pitch;
    this.swoop = {
      from: this.position.clone(),
      to,
      target,
      t: 0,
      seconds: from.seconds,
      rise: 0,
      swing: from.back * from.swing,
      yaw: this.yaw,
      pitch: this.pitch,
      over: new Float32Array(2),
      lifted: 1,
      falling: true,
    };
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
    to.y = Math.max(to.y, this.solids.topNear(to.x, to.z, 3) + BUMP.over + 1);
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
      over: new Float32Array(0),
      lifted: 0,
      falling: false,
    };
    this.swoop.over = this.clearance(this.swoop);
    if (this.swoop.over[0] < 0.1) {
      this.swoop.lifted = 1;
    }
    this.velocity.set(0, 0, 0);
  }

  /** Where a flight is after a share of its time, but for the roofs. */
  private along(s: Swoop, t: number, at: THREE.Vector3): void {
    // Slow away, quick through the middle, slow to arrive; or if it comes in
    // falling, quick from the first and only slow to arrive.
    const e = s.falling
      ? 1 - (1 - t) * (1 - t) * (1 - t)
      : t * t * t * (t * (t * 6 - 15) + 10);
    const arc = Math.sin(Math.PI * e);
    const dx = s.to.x - s.from.x;
    const dz = s.to.z - s.from.z;
    const len = Math.hypot(dx, dz) || 1;
    at.set(
      s.from.x + dx * e + (-dz / len) * s.swing * arc,
      // Falling, the height goes first, and it levels out along the water.
      s.to.y +
        (s.from.y - s.to.y) * (s.falling ? Math.pow(1 - e, 1.35) : 1 - e) +
        s.rise * arc,
      s.from.z + dz * e + (dx / len) * s.swing * arc,
    );
  }

  /** How much higher a flight must be than its path, all the way along, to go
   *  over the roofs under it: worked out before it sets off, so that it climbs
   *  in good time and comes down gently. */
  private clearance(s: Swoop): Float32Array {
    const parts = BUMP.parts;
    const need = new Float32Array(parts + 1);
    const at = new THREE.Vector3();
    const last = s.from.clone();
    for (let k = 0; k <= parts; k++) {
      this.along(s, k / parts, at);
      const gone = Math.hypot(at.x - last.x, at.z - last.z);
      last.copy(at);
      const top = this.solids.topNear(at.x, at.z, this.radius(at) + gone);
      if (top > -Infinity) {
        const path = at.y;
        at.y = Math.max(at.y, top);
        need[k] = Math.max(0, top + this.radius(at) + BUMP.over - path);
      }
    }
    // Each roof is a hump with a flat top and long slopes; the highest hump
    // at each part of the way is the one that counts.
    const flat = BUMP.blur * 2 + 1;
    const slope = BUMP.ahead * parts;
    let over = need.map((_, k) => {
      let most = 0;
      for (let j = 0; j <= parts; j++) {
        const u = Math.min(1, Math.max(0, Math.abs(j - k) - flat) / slope);
        most = Math.max(most, need[j] * (0.5 + 0.5 * Math.cos(Math.PI * u)));
      }
      return most;
    });
    for (let twice = 0; twice < 2; twice++) {
      const sharp = over;
      over = sharp.map((_, k) => {
        let sum = 0;
        for (let j = -BUMP.blur; j <= BUMP.blur; j++) {
          sum += sharp[Math.min(parts, Math.max(0, k + j))];
        }
        return sum / (BUMP.blur * 2 + 1);
      });
    }
    return over;
  }

  /** One step of a flight in progress. False once it is over. */
  private stepSwoop(dt: number): boolean {
    const s = this.swoop;
    if (!s) {
      return false;
    }
    if (s.lifted < 1) {
      // Beside a house it goes straight up first, and on from over the eaves.
      s.lifted = Math.min(1, s.lifted + dt / BUMP.liftSeconds);
    } else {
      s.t = Math.min(1, s.t + dt / s.seconds);
    }
    this.along(s, s.t, this.position);
    const part = s.t * (s.over.length - 1);
    const i = Math.min(s.over.length - 2, Math.floor(part));
    const over = s.over[i] + (s.over[i + 1] - s.over[i]) * (part - i);
    this.position.y += over * THREE.MathUtils.smoothstep(s.lifted, 0, 1);
    // The head turns to the place early, and stays on it all the way in.
    const lx = s.target.x - this.position.x;
    const ly = s.target.y - this.position.y;
    const lz = s.target.z - this.position.z;
    const wantYaw = Math.atan2(-lx, -lz);
    const wantPitch = Math.atan2(ly, Math.hypot(lx, lz));
    const look = Math.min(1, s.t * (s.falling ? 1.35 : 2.2));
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
