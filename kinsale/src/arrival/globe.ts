import {ARRIVAL} from "../config";
import {CLOUD_FRAGMENT, FLIGHT_FRAGMENT, VERTEX} from "./globeShaders";

// The Earth from space, and the way down to Kinsale through a cloud.
//
// Plain WebGL with one big triangle and the ball worked out for each pixel,
// not three.js: this runs in a worker of its own (globe.worker.ts), which
// would otherwise need a second copy of three to download, just when there is
// already the most to do.

/** The pictures of the Earth, each closer than the last. */
const NAMES = ["world", "europe", "britain", "munster", "coast"] as const;
type Name = (typeof NAMES)[number];

/** Where to fetch each of them from. */
export type GlobePictures = Record<Name, string>;

type Canvas = HTMLCanvasElement | OffscreenCanvas;

const RAD = Math.PI / 180;
const {pictures: BOXES} = ARRIVAL;

export class Globe {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly at = new Map<string, WebGLUniformLocation | null>();
  /** How much of each picture shows, so that it fades in when it arrives. */
  private readonly shown = NAMES.map(() => 0);
  private readonly here = NAMES.map(() => false);
  /** Pictures that have arrived, or never will. */
  private readonly settled = NAMES.map(() => false);

  /** How far along the way down, 0 to 1, and how fast. */
  private along = 0;
  private speed = 0;
  private goal = 0;
  private last = -1;
  private time = 0;
  /** Set once the town is ready: how long the dive has gone on, and from what
   *  height it began. */
  private dive: {for: number; lasts: number; from: number} | null = null;

  constructor(
    private readonly canvas: Canvas,
    pictures: GlobePictures,
  ) {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
    }) as WebGL2RenderingContext | null;
    if (!gl) {
      throw new Error("no WebGL for the globe");
    }
    this.gl = gl;
    this.program = this.build(FLIGHT_FRAGMENT);
    gl.bindVertexArray(gl.createVertexArray());
    this.drawClouds();
    gl.useProgram(this.program);
    gl.uniform1i(this.where("clouds"), 0);
    NAMES.forEach((name, i) => {
      gl.uniform1i(this.where(name), i + 1);
      void this.fetchPicture(i, pictures[name]);
      if (name !== "world") {
        const {south, west, north, east} = BOXES[name];
        gl.uniform4f(
          this.where(`${name}Box`),
          west * RAD,
          north * RAD,
          1 / ((east - west) * RAD),
          1 / ((north - south) * RAD),
        );
      }
    });
    gl.uniform1f(this.where("lat0"), ARRIVAL.lat * RAD);
    gl.uniform1f(this.where("lon0"), ARRIVAL.lon * RAD);
    gl.uniform3fv(this.where("sun"), ARRIVAL.sun);
    gl.uniform3fv(this.where("grey"), ARRIVAL.grey);
    gl.uniform1f(this.where("radius"), ARRIVAL.radius);
  }

  /** Whether there is land to see on it. Until then it hangs where it is, and
   *  there is a picture of it to look at instead: see arrival.ts. */
  get ready(): boolean {
    return this.settled[0] && this.settled[1];
  }

  resize(width: number, height: number): void {
    this.canvas.width = width;
    this.canvas.height = height;
  }

  /** Make for this far along the way, and do not go past it. */
  headFor(goal: number): void {
    this.goal = Math.max(this.goal, goal);
  }

  /** The town is ready: down through the cloud. */
  land(): void {
    this.dive ??= {
      for: 0,
      lasts: ARRIVAL.dive + ARRIVAL.diveFromSpace * (1 - this.along),
      from: this.height(),
    };
  }

  /** Draws one picture. True once there is nothing but grey to see. */
  frame(now: number): boolean {
    const dt =
      this.last < 0 || !this.ready
        ? 0
        : Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    this.here.forEach((here, i) => {
      if (here) {
        // These two are on it from the first.
        this.shown[i] =
          i < 2 ? 1 : Math.min(1, this.shown[i] + dt / ARRIVAL.fadeIn);
      }
    });

    let grey = 0;
    let height: number;
    if (this.dive) {
      this.dive.for += dt;
      const t = Math.min(1, this.dive.for / this.dive.lasts);
      const down = t * t * (3 - 2 * t);
      height = this.dive.from * Math.pow(ARRIVAL.bottom / this.dive.from, down);
      grey = Math.min(1, Math.max(0, (t - 0.5) / 0.24));
    } else {
      // A spring with no bounce in it, so that the way down neither starts
      // nor stops with a jerk however unevenly the work gets done.
      const w = ARRIVAL.eager;
      this.speed +=
        ((this.goal - this.along) * w * w - 2 * w * this.speed) * dt;
      this.along = Math.min(1, this.along + this.speed * dt);
      height = this.height();
    }
    this.draw(height, grey * grey * (3 - 2 * grey));
    return grey >= 1;
  }

  /** Gives back the graphics memory at once, not whenever it is tidied up. */
  dispose(): void {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  /** Metres up. The same share of the height goes each second, which is what
   *  makes the ground come up evenly from so far away. */
  private height(): number {
    return ARRIVAL.top * Math.pow(ARRIVAL.wait / ARRIVAL.top, this.along);
  }

  private draw(height: number, grey: number): void {
    const {gl, canvas} = this;
    const {width, height: tall} = canvas;
    gl.viewport(0, 0, width, tall);
    gl.uniform2f(this.where("size"), width, tall);
    // The angle is across the shorter side, or a phone held upright would cut
    // the sides off the Earth.
    gl.uniform1f(
      this.where("lens"),
      (2 * Math.tan((ARRIVAL.fov * RAD) / 2)) / Math.min(width, tall),
    );
    gl.uniform1f(this.where("height"), height);
    gl.uniform1f(this.where("time"), this.time);
    gl.uniform1f(this.where("greyness"), grey);
    gl.uniform1fv(this.where("shown"), this.shown);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private where(name: string): WebGLUniformLocation | null {
    let at = this.at.get(name);
    if (at === undefined) {
      at = this.gl.getUniformLocation(this.program, name);
      this.at.set(name, at);
    }
    return at;
  }

  /** The weather over the whole Earth, worked out once into a picture. Doing
   *  it afresh for each pixel is too much for a tablet. */
  private drawClouds(): void {
    const {gl} = this;
    const [w, h] = ARRIVAL.cloudMap;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    const levels = Math.floor(Math.log2(w)) + 1;
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, w, h);
    this.smooth();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    const target = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture,
      0,
    );
    const program = this.build(CLOUD_FRAGMENT);
    gl.useProgram(program);
    gl.uniform2f(gl.getUniformLocation(program, "size"), w, h);
    gl.viewport(0, 0, w, h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(target);
    gl.deleteProgram(program);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  private async fetchPicture(i: number, url: string): Promise<void> {
    const {gl} = this;
    const unit = i + 1;
    gl.activeTexture(gl.TEXTURE0 + unit);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([10, 30, 60, 255]),
    );
    this.smooth();
    try {
      const image = await createImageBitmap(await (await fetch(url)).blob());
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        image,
      );
      gl.generateMipmap(gl.TEXTURE_2D);
      image.close();
      this.here[i] = true;
    } catch {
      // A blue ball with clouds on it will do. This must never be what stops
      // the town from loading.
    }
    this.settled[i] = true;
  }

  private smooth(): void {
    const {gl} = this;
    const set = (name: number, value: number): void =>
      gl.texParameteri(gl.TEXTURE_2D, name, value);
    set(gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    set(gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    set(gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    set(gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private build(fragment: string): WebGLProgram {
    const {gl} = this;
    const program = gl.createProgram()!;
    for (const [kind, text] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const why = (gl.getAttachedShaders(program) ?? [])
        .map(s => gl.getShaderInfoLog(s))
        .join("\n");
      throw new Error(`globe: ${why}`);
    }
    return program;
  }
}
