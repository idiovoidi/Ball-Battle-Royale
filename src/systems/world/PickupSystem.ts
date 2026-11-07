import { PICKUPS, PICKUP_KINDS } from "../../config/Pickups";
import type { SimSystem } from "../../core/System";
import { dist, type Vec2 } from "../../core/Vec2";
import { createPickup } from "../../entities/ArenaFactory";
import type { SimContext } from "../../resources/SimContext";
import { guarded } from "../../utils/Decorators";
import type { DamageService } from "../combat/DamageService";
import { PICKUP_EFFECTS } from "./PickupEffects";

/** Spawns power-ups on safe ground, expires them, and applies them on contact. */
export class PickupSystem implements SimSystem {
  readonly name = "pickups";
  private spawnIn: number;
  private openingDone = false;

  constructor(
    private readonly ctx: SimContext,
    private readonly damage: DamageService,
  ) {
    this.spawnIn = ctx.config.pickups.firstSpawnDelay;
  }

  @guarded()
  update(dt: number): void {
    const { world, arena, bus, match } = this.ctx;
    if (!match.isCombatActive) return;
    if (!this.openingDone) {
      this.openingDone = true;
      for (let i = 0; i < this.ctx.config.pickups.openingBurst; i++)
        this.spawn();
    }

    const balls = world
      .query("transform", "body", "health")
      .filter((e) => !world.has(e, "falling"));

    for (const p of world.query("pickup", "transform")) {
      const pickup = world.require(p, "pickup");
      const pos = world.require(p, "transform").pos;
      pickup.life -= dt;
      if (pickup.life <= 0 || !arena.isSolidAt(pos)) {
        world.destroy(p);
        bus.emit("pickupExpired", { pickup: p });
        continue;
      }
      const collector = balls.find(
        (b) =>
          dist(world.require(b, "transform").pos, pos) <
          world.require(b, "body").radius + pickup.radius,
      );
      if (collector !== undefined) {
        PICKUP_EFFECTS[pickup.kind](this.ctx, collector, this.damage);
        world.destroy(p);
        bus.emit("pickupCollected", {
          pickup: p,
          kind: pickup.kind,
          collector,
          pos: { ...pos },
        });
      }
    }

    this.spawnIn -= dt;
    if (this.spawnIn <= 0) {
      const [min, max] = this.ctx.config.pickups.interval;
      this.spawnIn = this.ctx.rng.range(min, max);
      if (world.query("pickup").length < this.ctx.config.pickups.maxActive)
        this.spawn();
    }
  }

  private spawn(): void {
    const { world, rng, arena, bus } = this.ctx;
    const blockers: Vec2[] = world
      .query("transform")
      .map((e) => world.require(e, "transform").pos);
    for (let attempt = 0; attempt < 12; attempt++) {
      const pos = arena.randomSafePoint(rng, 1.5);
      if (blockers.some((b) => dist(b, pos) < 1.8)) continue;
      const kind = rng.weighted(
        PICKUP_KINDS.map((k) => ({ value: k, weight: PICKUPS[k].weight })),
      );
      const pickup = createPickup(this.ctx, kind, pos);
      bus.emit("pickupSpawned", { pickup, kind, pos });
      return;
    }
  }
}
