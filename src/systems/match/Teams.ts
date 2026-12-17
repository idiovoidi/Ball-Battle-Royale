import type { GameWorld } from "../../components";
import { len, sub, type Vec2 } from "../../core/Vec2";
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

/** How teammates treat each other. Only used when balls share a team. */
export const TEAMMATES = {
  /** Gap (between surfaces) inside which teammates steer apart. */
  spacing: 2.2,
  /** Weight of that steering against the ball's own plan. */
  spacingWeight: 1.4,
  /** Bounce between teammates, as a share of a normal bump (no rebound). */
  bumpScale: 0.35,
} as const;

/**
 * Steering away from nearby teammates, stronger the closer they are and
 * strongest when the teammate is the one nearer the edge, so balls stop
 * shoving their own side off. Zero in free-for-all.
 */
export function teammateSeparation(
  world: GameWorld,
  self: Entity,
  pos: Vec2,
  radius: number,
): Vec2 {
  const team = teamOf(world, self);
  if (team === null) return { x: 0, z: 0 };
  let x = 0;
  let z = 0;
  for (const other of world.query("transform", "body", "identity")) {
    if (other === self || world.has(other, "falling")) continue;
    if (teamOf(world, other) !== team) continue;
    const opos = world.require(other, "transform").pos;
    const away = sub(pos, opos);
    const d = len(away);
    const gap = d - radius - world.require(other, "body").radius;
    if (gap >= TEAMMATES.spacing || d < 1e-4) continue;
    const closeness = 1 - Math.max(0, gap) / TEAMMATES.spacing;
    // The ball nearer the middle gives way to the one nearer the edge.
    const giveWay = len(opos) > len(pos) ? 1.5 : 1;
    x += (away.x / d) * closeness * giveWay;
    z += (away.z / d) * closeness * giveWay;
  }
  return { x, z };
}
