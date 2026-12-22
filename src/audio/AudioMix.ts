/**
 * Pure helpers for the sound mix, kept apart from AudioSystem so they can be
 * tested without WebAudio.
 */

/**
 * Tracks how busy the soundscape is. Each busy sound (hits, dashes, pickups)
 * adds one; the level halves every `halfLife` seconds. Big Chaos brawls and
 * fast-forward push it up, and `duck()` turns those sounds down to match.
 */
export class BusyMeter {
  private level = 0;
  private at = 0;

  constructor(private readonly halfLife = 0.25) {}

  /** Current level at time `now` (seconds). */
  read(now: number): number {
    const dt = Math.max(0, now - this.at);
    this.level *= Math.pow(0.5, dt / this.halfLife);
    this.at = now;
    return this.level;
  }

  /** Records one busy sound at `now` and returns the level before it. */
  hit(now: number): number {
    const before = this.read(now);
    this.level = before + 1;
    return before;
  }
}

/** Gain multiplier for a busy sound given the meter level. */
export function duck(level: number): number {
  return Math.min(1, Math.max(0.35, 1 / (1 + 0.18 * Math.max(0, level - 2))));
}

/**
 * Countdown ticks before a ring collapses. Returns a quarter-second slot id
 * when a tick should sound at this many seconds before the collapse, or null.
 * Ticks every half second inside `window`, every quarter second in the last
 * second. Callers play a tick when the returned id changes.
 */
export function warningSlot(remaining: number, window: number): number | null {
  if (!(remaining > 0) || remaining > window) return null;
  const q = Math.ceil(remaining * 4);
  return q <= 4 || q % 2 === 0 ? q : null;
}
