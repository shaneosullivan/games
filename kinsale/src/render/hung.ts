import {BOX} from "../config";

/**
 * Whether the graphics card has stopped. The page goes on giving it pictures to
 * draw, and is told nothing, while on the screen the last one stays for good.
 * So now and then a flag is put in with them, and looked for afterwards.
 */
export class Hung {
  private flag: WebGLSync | null = null;
  private put = 0;
  private last = 0;

  constructor(private readonly gl: WebGL2RenderingContext) {}

  /** Call once a frame, when it has been given all of it. */
  since(now: number): boolean {
    const {gl} = this;
    // Time in which the page was given no frames either is not the card's.
    this.put += Math.max(0, now - this.last - 1000);
    this.last = now;
    if (!this.flag) {
      this.flag = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      this.put = now;
      return false;
    }
    const there =
      gl.getSyncParameter(this.flag, gl.SYNC_STATUS) !== gl.UNSIGNALED;
    if (there) {
      gl.deleteSync(this.flag);
      this.flag = null;
      return false;
    }
    return now - this.put > BOX.hung;
  }
}
