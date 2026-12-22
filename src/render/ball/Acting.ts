import { angleDiff } from "../../core/Vec2";
import type { Gesture } from "../../feelings/Feeling";

/** How far a face may turn from the viewer, in radians. */
const MAX_TURN = 0.85;

/**
 * Stage trick: the head turns toward what it cares about, but never so far
 * that the viewer loses the face. The eyes cover the rest. When the target is
 * almost straight behind, the head keeps to the side it's already on, so it
 * doesn't flick from one to the other.
 */
export function headAngle(
  wanted: number,
  toViewer: number,
  current: number,
): number {
  let away = angleDiff(toViewer, wanted);
  if (Math.abs(away) > 2.5) {
    const side = angleDiff(toViewer, current) < 0 ? -1 : 1;
    away = side * Math.abs(away);
  }
  return toViewer + MAX_TURN * Math.tanh(away / MAX_TURN);
}

/** Offsets a gesture adds on top of the ball's own motion (unit ball). */
export interface BodyPose {
  x: number;
  y: number;
  scale: number;
  /** Added height: positive stretches, negative squashes. */
  stretch: number;
  yaw: number;
  pitch: number;
  roll: number;
  /** 0..1, how shut a laughing mouth is right now. */
  voice: number;
}

export const REST: Readonly<BodyPose> = {
  x: 0,
  y: 0,
  scale: 1,
  stretch: 0,
  yaw: 0,
  pitch: 0,
  roll: 0,
  voice: 0,
};

/** Writes the pose of `gesture` at time `t` into `out`, faded by `weight`. */
export function playGesture(
  gesture: Gesture | null,
  t: number,
  weight: number,
  out: BodyPose,
): BodyPose {
  Object.assign(out, REST);
  if (gesture === null) return out;
  switch (gesture) {
    case "laugh": {
      const beat = Math.sin(t * 21);
      out.stretch = beat * 0.08;
      out.pitch = 0.24 + beat * 0.05;
      out.roll = Math.sin(t * 5) * 0.12;
      out.voice = 0.5 + beat * 0.5;
      break;
    }
    case "hop": {
      const up = Math.abs(Math.sin(t * 8.5));
      out.y = up * 0.4;
      out.stretch = up * 0.12 - 0.08;
      out.roll = Math.sin(t * 8.5) * 0.18;
      break;
    }
    case "shiver":
      out.x = Math.sin(t * 62) * 0.028;
      out.stretch = -0.07;
      break;
    case "nod":
      out.pitch = -Math.sin(t * 7) * 0.26 * Math.exp(-t * 1.1);
      break;
    case "shake":
      out.yaw = Math.sin(t * 15) * 0.42 * Math.exp(-t * 1.4);
      break;
    case "puff":
      // Swells up, holds, and lets go.
      out.scale = 1 + 0.16 * Math.min(1, t * 6);
      out.stretch = 0.05;
      out.pitch = 0.12;
      break;
    case "twirl": {
      const p = Math.min(1, t / 1.1);
      out.yaw = Math.PI * 4 * p * p * (3 - 2 * p);
      out.y = Math.sin(p * Math.PI) * 0.35;
      out.stretch = Math.sin(p * Math.PI) * 0.1;
      break;
    }
    case "flinch": {
      const p = Math.min(1, t / 0.32);
      out.y = Math.sin(p * Math.PI) * 0.26;
      out.stretch = (1 - p) * 0.16 - 0.05;
      out.pitch = 0.12;
      break;
    }
    case "droop":
      out.stretch = -0.13;
      out.pitch = -0.24;
      break;
    case "peek":
      out.pitch = -0.16;
      out.roll = 0.22;
      out.stretch = 0.07;
      break;
  }
  out.x *= weight;
  out.y *= weight;
  out.scale = 1 + (out.scale - 1) * weight;
  out.stretch *= weight;
  out.pitch *= weight;
  out.roll *= weight;
  out.voice *= weight;
  // Whole turns must not unwind when a twirl fades.
  if (gesture !== "twirl") out.yaw *= weight;
  return out;
}
