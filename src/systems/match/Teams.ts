import type { GameWorld } from "../../components";
import type { Entity } from "../../core/World";

/** Team of a ball, or null in free-for-all (or for non-balls). */
export function teamOf(world: GameWorld, e: Entity): number | null {
  return world.get(e, "identity")?.team ?? null;
}

/** True when both balls are on the same team. Always false in free-for-all. */
export function sameTeam(world: GameWorld, a: Entity, b: Entity): boolean {
  const ta = teamOf(world, a);
  return ta !== null && ta === teamOf(world, b);
}
