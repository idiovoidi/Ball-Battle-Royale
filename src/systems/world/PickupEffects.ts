import type { PickupKind } from "../../config/Pickups";
import type { Entity } from "../../core/World";
import type { SimContext } from "../../resources/SimContext";
import type { DamageService } from "../combat/DamageService";

export type PickupEffect = (
  ctx: SimContext,
  collector: Entity,
  damage: DamageService,
) => void;

const MAX_SPIKE_HITS = 6;

/** One handler per pickup kind; add a kind by adding an entry here and in config/Pickups. */
export const PICKUP_EFFECTS: Record<PickupKind, PickupEffect> = {
  heal: (ctx, e, damage) => {
    const health = ctx.world.require(e, "health");
    damage.heal(e, health.max * ctx.config.pickups.heal.ratio);
  },
  shield: (ctx, e) => {
    const status = ctx.world.require(e, "status");
    status.shield = ctx.config.pickups.shield.amount;
    status.shieldTime = ctx.config.pickups.shield.duration;
  },
  spikes: (ctx, e) => {
    const status = ctx.world.require(e, "status");
    status.spikes = Math.min(
      MAX_SPIKE_HITS,
      status.spikes + ctx.config.pickups.spikes.hits,
    );
  },
  heavy: (ctx, e) => {
    ctx.world.require(e, "status").heavy = ctx.config.pickups.heavy.duration;
  },
  haste: (ctx, e) => {
    ctx.world.require(e, "status").haste = ctx.config.pickups.haste.duration;
  },
};
