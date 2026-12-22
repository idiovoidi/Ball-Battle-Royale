/** Phone and tablet tuning: how the camera frames, and how sharp to render. */

const LANDSCAPE_HALF_TAN = Math.tan(0.78 / 2);
const PORTRAIT_HALF_TAN = 0.32;

/** Sharpest first; each step down is taken when the frame rate stays low. */
const RATIOS = [1.5, 1.25, 1, 0.8];
/** Seconds of play averaged before judging the frame rate. */
const WINDOW = 2;
const LOW_FPS = 40;
/** Longer frames are hitches (loading, app switches), not a slow GPU. */
const HITCH = 0.25;

export interface Framing {
  /** Vertical field of view in radians. */
  fov: number;
  /** Multiplier on the camera distance. */
  distance: number;
}

/**
 * Keeps the arena's width in view on tall screens. Landscape is unchanged;
 * portrait widens the view and backs the camera off a little.
 */
export function framingFor(aspect: number): Framing {
  const safe = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const halfTan = Math.max(LANDSCAPE_HALF_TAN, PORTRAIT_HALF_TAN / safe);
  const width = Math.min(LANDSCAPE_HALF_TAN, halfTan * safe);
  return {
    fov: 2 * Math.atan(halfTan),
    distance: LANDSCAPE_HALF_TAN / width,
  };
}

/** True on devices whose main pointer is a finger. */
export function isTouchDevice(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches
  );
}

/**
 * Picks how many render pixels to use per CSS pixel. Starts below a phone's
 * full density and steps down while the game can't hold a smooth frame rate.
 */
export class ResolutionGovernor {
  private step = 0;
  private time = 0;
  private frames = 0;

  constructor(private readonly devicePixelRatio: number) {}

  get ratio(): number {
    return Math.min(this.devicePixelRatio, RATIOS[this.step]);
  }

  /** Feed every frame's real duration; true when `ratio` just changed. */
  sample(dt: number): boolean {
    if (dt <= 0 || dt > HITCH) return false;
    this.time += dt;
    this.frames++;
    if (this.time < WINDOW) return false;
    const fps = this.frames / this.time;
    this.time = 0;
    this.frames = 0;
    if (fps >= LOW_FPS) return false;
    const before = this.ratio;
    while (this.step < RATIOS.length - 1 && this.ratio === before) this.step++;
    return this.ratio !== before;
  }
}
