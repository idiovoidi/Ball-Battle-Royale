import type {
  Body,
  Brain,
  Mover,
  TacticId,
  Transform,
} from "../../../components";
import type { Traits } from "../../../config/Archetypes";
import type { Entity } from "../../../core/World";
import type { SimContext } from "../../../resources/SimContext";
import type { AbilityService } from "../../combat/AbilityService";

export interface TacticContext {
  readonly sim: SimContext;
  readonly abilities: AbilityService;
  readonly e: Entity;
  readonly dt: number;
  readonly t: Transform;
  readonly body: Body;
  readonly mover: Mover;
  readonly brain: Brain;
  readonly traits: Traits;
  readonly safeRadius: number;
}

/**
 * Executes one AI plan every tick by writing movement intent and triggering
 * abilities. Returns false when the plan is finished or invalid, which makes
 * the brain re-think immediately.
 */
export interface Tactic {
  readonly id: TacticId;
  /** Whether TacticSystem should add edge-avoidance steering afterwards. */
  readonly avoidEdges: boolean;
  execute(tc: TacticContext): boolean;
}

export function nameOf(tc: TacticContext, e: Entity | null): string {
  return tc.sim.roster.nameOf(e);
}

export function isTargetable(tc: TacticContext, e: Entity | null): e is Entity {
  return (
    e !== null && tc.sim.world.isAlive(e) && !tc.sim.world.has(e, "falling")
  );
}
