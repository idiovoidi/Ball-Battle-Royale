import type { StrikeTag } from "../components";
import type { PickupKind } from "../config/Pickups";
import type { EventBus } from "../core/EventBus";
import type { Vec2 } from "../core/Vec2";
import type { Entity } from "../core/World";
import type { MatchPhase } from "../resources/MatchState";

export type EliminationCause = "knockout" | "ringout" | "decay";

export interface GameEvents {
  matchPhase: { phase: MatchPhase; previous: MatchPhase };
  countdown: { value: number };
  ringWarning: { ring: number; collapseIn: number };
  ringCollapseStart: { ring: number };
  segmentCollapsed: { ring: number; segment: number };
  suddenDeath: Record<string, never>;

  dashTelegraph: { entity: Entity; dir: Vec2; pos: Vec2 };
  dashStarted: { entity: Entity; dir: Vec2 };
  braced: { entity: Entity };
  dodged: { entity: Entity; dir: Vec2 };
  landed: { entity: Entity; speed: number };

  impact: {
    a: Entity;
    b: Entity;
    attacker: Entity;
    point: Vec2;
    strength: number;
    tags: StrikeTag[];
  };
  damaged: {
    target: Entity;
    source: Entity | null;
    amount: number;
    absorbed: number;
    tags: StrikeTag[];
    pos: Vec2;
  };
  bumperHit: { bumper: Entity; ball: Entity; point: Vec2 };
  bumperRemoved: { bumper: Entity };

  fallStarted: { entity: Entity };
  eliminated: {
    victim: Entity;
    killer: Entity | null;
    cause: EliminationCause;
    pos: Vec2;
    placement: number;
  };
  killLeader: { entity: Entity | null };

  pickupSpawned: { pickup: Entity; kind: PickupKind; pos: Vec2 };
  pickupCollected: {
    pickup: Entity;
    kind: PickupKind;
    collector: Entity;
    pos: Vec2;
  };
  pickupExpired: { pickup: Entity };

  matchEnded: {
    winner: Entity | null;
    reason: "lastStanding" | "teamWin" | "timeLimit" | "draw";
  };
}

export type GameBus = EventBus<GameEvents>;
