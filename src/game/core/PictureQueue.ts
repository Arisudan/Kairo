/** A picture that takes this long, in milliseconds, is slow. */
const SLOW = 100;
/** After this many quick pictures in a row they may overlap, and only one every so many milliseconds is watched, as that costs a little. */
const PROVEN = 30;
const EVERY = 1000;
/** A picture not reported back after this long is taken as drawn, so that a faulty driver cannot stop the view. */
const LOST = 20000;

type Fences = Pick<WebGL2RenderingContext, 'fenceSync' | 'getSyncParameter' | 'deleteSync' | 'flush' | 'SYNC_GPU_COMMANDS_COMPLETE' | 'SYNC_STATUS' | 'UNSIGNALED'>;

/**
 * Keeps pictures from piling up in the graphics process. Asking for one takes the game a few
 * milliseconds, but without a graphics card drawing it takes seconds; everything that then has to
 * wait for an answer, such as preparing a shader, froze the page until the whole pile was drawn.
 * While there is no room the game itself goes on, and only the picture waits.
 */
export class PictureQueue {
  /** The picture being watched. */
  private watched: { fence: WebGLSync; since: number } | null = null;
  /** How long the last watched picture took. */
  private took = Infinity;
  /** Quick pictures in a row. The first ones show little yet, so a few of them prove nothing. */
  private quick = 0;
  private looked = 0;

  constructor(private readonly gl: Fences) {}

  /** Whether the last picture took long. */
  get slow() {
    return this.took >= SLOW;
  }

  /** Whether another picture may be asked for at `now`. */
  hasRoom(now: number): boolean {
    const { gl, watched } = this;
    if (!watched) return true;
    const age = now - watched.since;
    if (gl.getSyncParameter(watched.fence, gl.SYNC_STATUS) === gl.UNSIGNALED && age < LOST) return this.quick >= PROVEN && age < SLOW;
    gl.deleteSync(watched.fence);
    this.watched = null;
    this.took = age;
    this.quick = age < SLOW ? this.quick + 1 : 0;
    return true;
  }

  /** Call right after asking for a picture. */
  add(now: number) {
    if (this.watched || (this.quick >= PROVEN && now - this.looked < EVERY)) return;
    this.looked = now;
    const fence = this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) return; // the graphics context is lost
    this.gl.flush();
    this.watched = { fence, since: now };
  }
}
