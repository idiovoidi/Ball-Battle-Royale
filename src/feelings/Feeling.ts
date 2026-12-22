import type { Emotion } from "../components";
import type { Entity } from "../core/World";

/** Everything a face can show: the sim's emotions plus social ones. */
export type Mood =
  | Emotion
  | "determined"
  | "roaring"
  | "strained"
  | "shocked"
  | "terrified"
  | "gloating"
  | "proud"
  | "cheering"
  | "relieved"
  | "sad"
  | "sulky"
  | "sheepish"
  | "curious"
  | "scheming"
  | "eager"
  | "weary"
  | "winking";

/** Short body language played on top of a mood. */
export type Gesture =
  | "laugh"
  | "hop"
  | "shiver"
  | "nod"
  | "shake"
  | "puff"
  | "twirl"
  | "flinch"
  | "droop"
  | "peek";

/** What a ball is looking at. */
export type Gaze =
  | { at: "ball"; ball: Entity }
  | { at: "point"; x: number; y: number; z: number }
  | { at: "viewer" };

/** What one ball shows this frame. Presentation only. */
export interface Feeling {
  mood: Mood;
  gesture: Gesture | null;
  gaze: Gaze | null;
  /** Turn the whole head toward the gaze, not just the eyes. */
  turn: boolean;
  /** Symbol to pop up beside the name, while it lasts. */
  emote: string | null;
  /** One line for the focus card, or null to show the current plan. */
  thought: string | null;
}

/** Read access for the UI. */
export interface FeelingReader {
  of(entity: Entity): Feeling | undefined;
}

export const looking = (ball: Entity): Gaze => ({ at: "ball", ball });
export const VIEWER: Gaze = { at: "viewer" };
