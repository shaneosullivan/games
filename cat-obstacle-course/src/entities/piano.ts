import * as THREE from "three";
import {PIANO} from "../config";
import type {Sounds} from "../core/audio";
import {entertainer, type Note, type Tune} from "../core/tune";
import {PALETTE as C, surface} from "../render/materials";
import {CANDLE_ROOM, PIANO_AT, UPSTAIRS} from "../world/house";
import {Kit} from "../world/kit";

/** Where one paw is over the keys: how far along from the middle of them, and
 *  how high above them, both in the house's own units. */
export interface OnKeys {
  x: number;
  up: number;
}

/** What the cat is doing at the piano, for its rig to act out. */
export interface Playing {
  left: OnKeys;
  right: OnKeys;
  /** Up to the keys from what it is sitting on, and along to them. */
  y: number;
  z: number;
  /** Goes from 0 to 1 with each beat, for nodding along to. */
  beat: number;
}

/** One paw, and how far through its half of the tune it has got. */
class Paw {
  readonly on: OnKeys;
  readonly key: THREE.Mesh;
  private next = 0;
  private readonly low: number;
  private readonly high: number;

  constructor(
    private readonly notes: ReadonlyArray<Note>,
    private readonly side: 1 | -1,
  ) {
    const all = notes.map(n => n.keys[0]);
    this.low = Math.min(...all);
    this.high = Math.max(...all);
    this.on = {x: this.over(notes[0]), up: PIANO.lift};
    const k = new Kit();
    k.of("gloss").box(0, 0, 0, PIANO.key * 0.9, 0.3, 0.012, C.gold, 0);
    this.key = k.mesh(surface());
    this.key.visible = false;
  }

  /** The key it hits for a note. Not the real one, or it would need arms as
   *  long as the piano: but up the tune is still up the keys. */
  private over(note: Note): number {
    const share = (note.keys[0] - this.low) / Math.max(1, this.high - this.low);
    const {near, far} = PIANO;
    const along =
      this.side > 0 ? near + share * (far - near) : -far + share * (far - near);
    return Math.round(along / PIANO.key) * PIANO.key;
  }

  /** Calls `hit` as each note comes down. */
  step(t: number, hit: (note: Note, x: number) => void): void {
    const {notes, on} = this;
    while (this.next < notes.length && notes[this.next].at <= t) {
      hit(notes[this.next], this.over(notes[this.next]));
      this.next++;
    }
    const was = notes[this.next - 1];
    const to = notes[this.next] ?? was;
    if (!was) {
      return;
    }
    const down = Math.min(was.lasts, PIANO.press);
    this.key.visible = t < was.at + down;
    this.key.position.x = this.over(was);
    // Stays on the key it has, and is over the next one just in time.
    const gap = Math.max(0.01, to.at - was.at);
    const move = Math.min(gap, PIANO.travel);
    const u = Math.max(0, Math.min(1, 1 - (to.at - t) / move));
    const from = this.over(was);
    on.x = from + (this.over(to) - from) * u * u * (3 - 2 * u);
    // Off the quick ones it hardly has time to come up.
    on.up =
      PIANO.lift * Math.sin(u * Math.PI) * (0.5 + move / PIANO.travel / 2);
  }

  seek(t: number): void {
    const i = this.notes.findIndex(n => n.at >= t);
    this.next = i < 0 ? this.notes.length : i;
  }
}

/** The piano in the candle room. The room has the piano itself: this is the
 *  playing of it, for as long as the cat sits still on the stool. */
export class Piano {
  readonly group = new THREE.Group();
  playing: Playing | null = null;

  private readonly tune: Tune = entertainer(PIANO.sixteenth);
  private readonly left = new Paw(this.tune.left, -1);
  private readonly right = new Paw(this.tune.right, 1);
  /** Every note there is, in order, for the sound to be got ready early. */
  private readonly score = [...this.tune.left, ...this.tune.right].sort(
    (a, b) => a.at - b.at,
  );
  private ready = 0;
  /** Times round, for the paws; and for the sound, which is ahead of them. */
  private lap = 0;
  private readyLap = 0;
  private t = 0;
  private waited = 0;
  private readonly floats: Array<{mesh: THREE.Mesh; age: number}> = [];
  private nextFloat = 0;

  constructor(private readonly sounds: Sounds) {
    const keys = new THREE.Group();
    keys.position.set(0, PIANO_AT.keys + 0.008, 0);
    keys.add(this.left.key, this.right.key);
    this.group.add(keys);
    for (const colour of [C.red, C.teal, C.purple, C.gold, C.blue, C.green]) {
      const k = new Kit();
      k.of("gloss").ball(-0.05, 0, 0.05, 0.075, 0.055, 0.03, colour, 10);
      k.box(0.015, 0, 0.05, 0.022, 0.022, 0.3, colour, 0);
      k.box(0.065, 0, 0.29, 0.12, 0.022, 0.06, colour, 0);
      const mesh = k.mesh(surface());
      mesh.visible = false;
      this.floats.push({mesh, age: Infinity});
      this.group.add(mesh);
    }
    this.group.position.set(PIANO_AT.x, UPSTAIRS, -PIANO_AT.keysD);
  }

  /** Is the cat on the piano itself, keys or lid? */
  isUnderneath(cat: THREE.Vector3): boolean {
    const d = -cat.z;
    return (
      Math.abs(cat.x - PIANO_AT.x) < 2.3 &&
      d > PIANO_AT.d &&
      // It stands against the far wall. There are stairs beyond that.
      d < CANDLE_ROOM.d1 &&
      cat.y - UPSTAIRS > PIANO_AT.keys - 0.05
    );
  }

  /** Is the cat up on the stool? */
  private within(cat: THREE.Vector3): boolean {
    return (
      Math.abs(cat.x - PIANO_AT.x) < 0.9 &&
      Math.abs(-cat.z - PIANO_AT.d) < 0.7 &&
      Math.abs(cat.y - UPSTAIRS - PIANO_AT.seat) < 0.05
    );
  }

  /** `still` is whether it is being left in peace. Says whether it has only
   *  now begun. */
  update(dt: number, cat: THREE.Vector3, still: boolean): boolean {
    this.waited = still && this.within(cat) ? this.waited + dt : 0;
    if (this.waited < PIANO.wait) {
      this.stop();
      return false;
    }
    const begun = !this.playing;
    if (begun) {
      this.t = -PIANO.breath;
      this.lap = this.readyLap = this.ready = 0;
      this.left.seek(0);
      this.right.seek(0);
      this.playing = {
        left: this.left.on,
        right: this.right.on,
        y: PIANO_AT.keys - PIANO_AT.seat,
        z: 0,
        beat: 0,
      };
      this.sounds.openPiano(-this.t);
    }
    this.t += dt;
    this.sound();
    const {again, length} = this.tune;
    if (this.t >= length) {
      this.t -= length - again;
      this.lap++;
      // From just before, or the note it goes back to would be missed.
      this.left.seek(again - 0.001);
      this.right.seek(again - 0.001);
    }
    this.left.step(this.t, (_, x) => this.puff(x));
    this.right.step(this.t, (_, x) => this.puff(x));
    const playing = this.playing!;
    playing.z = PIANO_AT.keysD + cat.z;
    playing.beat = (this.t / (PIANO.sixteenth * 4) + 8) % 1;
    return begun;
  }

  stop(): void {
    if (this.playing) {
      this.playing = null;
      this.left.key.visible = this.right.key.visible = false;
      this.sounds.shutPiano();
    }
  }

  reset(): void {
    this.waited = 0;
    this.stop();
    this.floats.forEach(f => (f.age = Infinity));
  }

  /** Hands over every note that is nearly due. The sound is kept in time by
   *  the sound's own clock, since frames come whenever they come. */
  private sound(): void {
    const {again, length} = this.tune;
    const round = length - again;
    // From the very start, laps and all.
    const now = this.t + this.lap * round;
    this.sounds.pianoAt(now);
    for (;;) {
      if (this.ready >= this.score.length) {
        this.ready = this.score.findIndex(n => n.at >= again);
        this.readyLap++;
      }
      const note = this.score[this.ready];
      const at = note.at + this.readyLap * round;
      if (at > now + PIANO.ahead) {
        return;
      }
      for (const key of note.keys) {
        this.sounds.pianoNote(key, at, note.lasts, 1 / note.keys.length);
      }
      this.ready++;
    }
  }

  private puff(x: number): void {
    const float = this.floats[this.nextFloat];
    if (float.age < PIANO.float) {
      return;
    }
    this.nextFloat = (this.nextFloat + 1) % this.floats.length;
    float.age = 0;
    float.mesh.position.set(x, PIANO_AT.keys + 0.35, -0.1);
  }

  render(dt: number, shown: boolean): void {
    this.group.visible = shown;
    this.floats.forEach((f, i) => {
      f.age += dt;
      const u = f.age / PIANO.float;
      f.mesh.visible = u < 1;
      if (u < 1) {
        const {position, rotation, scale} = f.mesh;
        position.y += dt * 0.75;
        position.x += Math.sin(f.age * 4 + i) * dt * 0.35;
        rotation.z = Math.sin(f.age * 5 + i) * 0.3;
        scale.setScalar(1.5 * Math.min(1, u * 8, (1 - u) * 4));
      }
    });
  }
}
