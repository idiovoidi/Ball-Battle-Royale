import type { ArchetypeId, Traits } from "../config/Archetypes";
import type { Entity } from "../core/World";

export interface Personality {
  archetype: ArchetypeId;
  traits: Traits;
}

export type TacticId =
  | "idle"
  | "hunt"
  | "evade"
  | "flee"
  | "recenter"
  | "collect"
  | "stalk"
  | "wander"
  | "celebrate";

export type EvadeMode = "brace" | "dodge" | "sidestep";

export type Emotion =
  | "focused"
  | "angry"
  | "happy"
  | "scared"
  | "hurt"
  | "dizzy"
  | "smug";

export interface Intent {
  icon: string;
  text: string;
}

export interface Brain {
  tactic: TacticId;
  target: Entity | null;
  pickup: Entity | null;
  evadeMode: EvadeMode;
  threat: Entity | null;
  thinkIn: number;
  tacticTime: number;
  grudges: Map<Entity, number>;
  wanderAngle: number;
  orbitSide: 1 | -1;
  emotion: Emotion;
  /** Temporary emotion override from events (hurt, happy after a kill). */
  moodOverride: Emotion | null;
  moodTimer: number;
  intent: Intent;
}
