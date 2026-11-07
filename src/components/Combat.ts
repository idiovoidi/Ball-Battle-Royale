import type { Entity } from "../core/World";
import type { Vec2 } from "../core/Vec2";

export interface Health {
  hp: number;
  max: number;
  lastHitBy: Entity | null;
  lastHitAt: number;
}

export interface Stamina {
  value: number;
  max: number;
  regen: number;
}

export type DashPhase = "ready" | "windup" | "active";

export interface DashState {
  phase: DashPhase;
  t: number;
  dir: Vec2;
  cooldown: number;
}

export interface BraceState {
  active: boolean;
  t: number;
  cooldown: number;
}

export interface DodgeState {
  t: number;
  cooldown: number;
}

export interface Abilities {
  dash: DashState;
  brace: BraceState;
  dodge: DodgeState;
}

export interface Status {
  stun: number;
  shield: number;
  shieldTime: number;
  spikes: number;
  heavy: number;
  haste: number;
  rage: boolean;
  /** Kill-growth stacks. */
  growth: number;
}

export type StrikeTag =
  | "dash"
  | "spikes"
  | "backstab"
  | "blocked"
  | "rage"
  | "decay"
  | "bumper";
