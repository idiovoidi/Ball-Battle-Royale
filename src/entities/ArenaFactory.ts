import type { PickupKind } from "../config/Pickups";
import { len, type Vec2 } from "../core/Vec2";
import type { Entity } from "../core/World";
import type { SimContext } from "../resources/SimContext";

export function createBumpers(ctx: SimContext): Entity[] {
  const { count, distance, radius, power, ring } = ctx.config.arena.bumpers;
  const offset = ctx.rng.range(0, Math.PI * 2);
  return Array.from({ length: count }, (_, i) => {
    const angle = offset + (i / count) * Math.PI * 2;
    const e = ctx.world.create();
    ctx.world.add(e, "transform", {
      pos: { x: Math.cos(angle) * distance, z: Math.sin(angle) * distance },
      y: 0,
      vy: 0,
      facing: 0,
      grounded: true,
      hopTimer: 0,
    });
    ctx.world.add(e, "bumper", { radius, power, ring });
    return e;
  });
}

export function createPickup(
  ctx: SimContext,
  kind: PickupKind,
  pos: Vec2,
): Entity {
  const e = ctx.world.create();
  ctx.world.add(e, "transform", {
    pos,
    y: 0,
    vy: 0,
    facing: 0,
    grounded: true,
    hopTimer: 0,
  });
  ctx.world.add(e, "pickup", {
    kind,
    radius: ctx.config.pickups.radius,
    life: ctx.config.pickups.life,
    ring: ctx.arena.ringIndexAt(len(pos)),
  });
  return e;
}
