import type * as THREE from "three";
import {GAUGE} from "../config";

// How hard the game is working: what the debug card (ui/debug.ts) has to say.
//
// Safari will not tell a page how much memory it has, or how long the graphics
// card took. So what goes to the card is added up as it is handed over, and a
// late picture is put down with all that went on in it, which is most of the
// way to knowing why it was late.

/** What was going on in one picture. */
interface Late {
  /** Milliseconds from the one before, and of that, how long the game's own
   *  sums and the asking took. What is left is the graphics card, or the
   *  browser tidying up. */
  each: number;
  own: number;
  at: number;
  triangles: number;
  calls: number;
  shadows: string;
  mirror: boolean;
  /** Megabytes sent to the card, and programs it had not had before. */
  sent: number;
  programs: number;
}

const MB = 1024 * 1024;

/** Bytes to a dot, for each way of keeping one that is used here. */
function bytesOf(gl: WebGL2RenderingContext, format: number): number {
  switch (format) {
    case gl.R8:
      return 1;
    case gl.RG8:
    case gl.R16F:
      return 2;
    case gl.RGBA16F:
    case gl.RG32F:
      return 8;
    case gl.RGBA32F:
      return 16;
    default:
      return 4;
  }
}

/** Adds up what the graphics card has been given to keep. */
class Kept {
  buffers = 0;
  textures = 0;
  targets = 0;
  /** Bytes handed over since this was last put back to nothing. */
  sent = 0;
  private readonly sizes = new WeakMap<object, number>();

  constructor(gl: WebGL2RenderingContext) {
    type Kind = "buffers" | "textures" | "targets";
    const keep = (kind: Kind, thing: object | null, bytes: number): void => {
      if (thing) {
        this[kind] += bytes - (this.sizes.get(thing) ?? 0);
        this.sizes.set(thing, bytes);
      }
    };
    const drop = (kind: Kind, thing: object | null): void => {
      if (thing) {
        this[kind] -= this.sizes.get(thing) ?? 0;
        this.sizes.delete(thing);
      }
    };
    // Each does just what it did, and then is written down. Asking what is
    // bound costs nothing: the browser knows, and need not ask the card.
    const after = (name: string, note: (a: Array<unknown>) => void): void => {
      const all = gl as unknown as Record<
        string,
        (...a: Array<unknown>) => unknown
      >;
      const was = all[name];
      all[name] = (...a) => {
        const out = was.apply(gl, a);
        note(a);
        return out;
      };
    };
    const lengthOf = (a: unknown): number =>
      typeof a === "number" ? a : ((a as ArrayBufferView)?.byteLength ?? 0);
    after("bufferData", ([to, data, , , length]) => {
      const bytes =
        typeof length === "number" && length > 0
          ? length *
            ((data as {BYTES_PER_ELEMENT?: number}).BYTES_PER_ELEMENT ?? 1)
          : lengthOf(data);
      const bound =
        to === gl.ELEMENT_ARRAY_BUFFER
          ? gl.ELEMENT_ARRAY_BUFFER_BINDING
          : to === gl.ARRAY_BUFFER
            ? gl.ARRAY_BUFFER_BINDING
            : null;
      if (bound !== null) {
        keep("buffers", gl.getParameter(bound) as object, bytes);
      }
      this.sent += bytes;
    });
    after("bufferSubData", ([, , data, , length]) => {
      this.sent +=
        typeof length === "number" && length > 0
          ? length *
            ((data as {BYTES_PER_ELEMENT?: number}).BYTES_PER_ELEMENT ?? 1)
          : lengthOf(data);
    });
    after("deleteBuffer", ([b]) => drop("buffers", b as object));
    const texture = (to: unknown): object | null =>
      gl.getParameter(
        to === gl.TEXTURE_2D
          ? gl.TEXTURE_BINDING_2D
          : to === gl.TEXTURE_3D
            ? gl.TEXTURE_BINDING_3D
            : to === gl.TEXTURE_2D_ARRAY
              ? gl.TEXTURE_BINDING_2D_ARRAY
              : gl.TEXTURE_BINDING_CUBE_MAP,
      ) as object | null;
    const stored = (
      to: unknown,
      levels: unknown,
      format: unknown,
      dots: number,
    ): void =>
      keep(
        "textures",
        texture(to),
        dots *
          bytesOf(gl, format as number) *
          ((levels as number) > 1 ? 4 / 3 : 1) *
          (to === gl.TEXTURE_CUBE_MAP ? 6 : 1),
      );
    after("texStorage2D", ([to, levels, format, w, h]) =>
      stored(to, levels, format, (w as number) * (h as number)),
    );
    after("texStorage3D", ([to, levels, format, w, h, d]) =>
      stored(to, levels, format, (w as number) * (h as number) * (d as number)),
    );
    // Pictures that are drawn into are made this way. Called with a picture
    // in hand it has fewer things to say, and no size.
    after("texImage2D", a => {
      if (a.length >= 9 && a[1] === 0 && a[0] === gl.TEXTURE_2D) {
        stored(a[0], 1, a[2], (a[3] as number) * (a[4] as number));
      }
    });
    after("texSubImage2D", a => {
      if (a.length >= 9) {
        this.sent += (a[4] as number) * (a[5] as number) * 4;
      } else {
        const of = a[a.length - 1] as {width?: number; height?: number};
        this.sent += (of?.width ?? 0) * (of?.height ?? 0) * 4;
      }
    });
    after("deleteTexture", ([t]) => drop("textures", t as object));
    const room = (samples: number, format: unknown, dots: number): void =>
      keep(
        "targets",
        gl.getParameter(gl.RENDERBUFFER_BINDING) as object,
        dots * Math.max(1, samples) * bytesOf(gl, format as number),
      );
    after("renderbufferStorage", ([, format, w, h]) =>
      room(1, format, (w as number) * (h as number)),
    );
    after("renderbufferStorageMultisample", ([, samples, format, w, h]) =>
      room(samples as number, format, (w as number) * (h as number)),
    );
    after("deleteRenderbuffer", ([b]) => drop("targets", b as object));
  }
}

export class Gauge {
  private readonly kept: Kept;
  /** Milliseconds for each of the last so many pictures, round and round. */
  private readonly each = new Float32Array(GAUGE.frames);
  private readonly own = new Float32Array(GAUGE.frames);
  private readonly triangles = new Float32Array(GAUGE.frames);
  private count = 0;
  private last = 0;
  private programs = 0;
  /** The latest ones that came late, oldest first. */
  private readonly late: Array<Late> = [];
  private lates = 0;
  /** Filled in as a picture is drawn, and read when the next one comes: how
   *  long it took is only known then. */
  private now: Omit<Late, "each" | "at"> = blank();
  private began = 0;
  private readonly laps = new Map<string, number>();
  private lapped = 0;
  private drawn = 0;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.kept = new Kept(renderer.getContext() as WebGL2RenderingContext);
  }

  /** The start of a picture, with the time the browser has for it. */
  begin(now: number): void {
    const each = now - this.last;
    if (!this.last) {
      // Some are drawn while the town is still going up, and nobody waits for
      // those in the middle of anything.
      this.laps.clear();
      this.drawn = 0;
      this.programs = this.renderer.info.programs?.length ?? 0;
    }
    if (this.last && each < GAUGE.away) {
      const k = this.count++ % GAUGE.frames;
      this.each[k] = each;
      this.own[k] = this.now.own;
      this.triangles[k] = this.now.triangles;
      if (each > GAUGE.late) {
        this.lates++;
        this.late.push({...this.now, each, at: now});
        if (this.late.length > GAUGE.kept) {
          this.late.shift();
        }
      }
    }
    this.last = now;
    this.now = blank();
    this.kept.sent = 0;
    this.began = this.lapped = performance.now();
  }

  /** All since the last of these was spent on this. */
  lap(name: string): void {
    const now = performance.now();
    this.laps.set(name, (this.laps.get(name) ?? 0) + now - this.lapped);
    this.lapped = now;
  }

  shadow(which: number): void {
    this.now.shadows += which;
  }

  mirror(): void {
    this.now.mirror = true;
  }

  /** The end of it, once it has all been asked for. */
  end(): void {
    const {info} = this.renderer;
    const programs = info.programs?.length ?? 0;
    Object.assign(this.now, {
      own: performance.now() - this.began,
      triangles: info.render.triangles,
      calls: info.render.calls,
      sent: this.kept.sent / MB,
      programs: Math.max(0, programs - this.programs),
    });
    this.programs = programs;
    this.drawn++;
  }

  /** How the last few dozen went, in a few words. */
  get short(): string {
    const n = Math.min(this.count, 30);
    let sum = 0;
    let worst = 0;
    for (let k = 1; k <= n; k++) {
      const each = this.each[(this.count - k) % GAUGE.frames];
      sum += each;
      worst = Math.max(worst, each);
    }
    const {buffers, textures, targets} = this.kept;
    return `${(sum / Math.max(1, n)).toFixed(0)} ms a frame, worst ${worst.toFixed(0)}, ${Math.round((buffers + textures + targets) / MB)} MB on the card`;
  }

  /** What there is to say, a line at a time. */
  report(): Array<string> {
    const n = Math.min(this.count, GAUGE.frames);
    const spread = (of: Float32Array, unit = 1, places = 1): string => {
      const all = of.slice(0, n).sort();
      const at = (share: number): string =>
        ((all[Math.floor((n - 1) * share)] ?? 0) / unit).toFixed(places);
      return `half ${at(0.5)}, 95% ${at(0.95)}, 99% ${at(0.99)}, worst ${at(1)}`;
    };
    const total = this.each.slice(0, n).reduce((a, b) => a + b, 0);
    const {info} = this.renderer;
    const {buffers, textures, targets} = this.kept;
    const mb = (bytes: number): string => `${Math.round(bytes / MB)} MB`;
    const {memory} = performance as {
      memory?: {usedJSHeapSize: number; jsHeapSizeLimit: number};
    };
    return [
      `FPS: ${total ? ((n * 1000) / total).toFixed(1) : "–"} over the last ${n} frames`,
      `Frame ms: ${spread(this.each)}`,
      `Script ms: ${spread(this.own)}`,
      `Triangles, thousands: ${spread(this.triangles, 1000, 0)}`,
      `Frames over ${GAUGE.late} ms: ${this.lates} of ${this.count}`,
      `Script by part, ms a frame: ${[...this.laps]
        .map(([k, ms]) => `${k} ${(ms / Math.max(1, this.drawn)).toFixed(2)}`)
        .join(", ")}`,
      "",
      `GPU memory (estimate): ${mb(buffers + textures + targets)}`,
      `  shapes ${mb(buffers)}, textures ${mb(textures)}, screens ${mb(targets)}`,
      `Script memory: ${
        memory
          ? `${mb(memory.usedJSHeapSize)} of ${mb(memory.jsHeapSizeLimit)}`
          : "this browser does not say"
      }`,
      `Geometries ${info.memory.geometries}, textures ${info.memory.textures}, programs ${info.programs?.length ?? 0}`,
      "",
      `Last ${this.late.length} late frames (ms; script ms; thousand triangles; calls; what else):`,
      ...this.late.map(l =>
        [
          `  ${(l.at / 1000).toFixed(1)}s: ${Math.round(l.each)}; ${l.own.toFixed(0)}; ${Math.round(l.triangles / 1000)}; ${l.calls}`,
          l.shadows && `shadows ${l.shadows}`,
          l.mirror && "reflection",
          l.sent > 0.05 && `sent ${l.sent.toFixed(1)} MB`,
          l.programs && `${l.programs} new programs`,
        ]
          .filter(Boolean)
          .join("; "),
      ),
    ];
  }
}

function blank(): Omit<Late, "each" | "at"> {
  return {
    own: 0,
    triangles: 0,
    calls: 0,
    shadows: "",
    mirror: false,
    sent: 0,
    programs: 0,
  };
}
