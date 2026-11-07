import type { StrikeTag } from "../../components";
import type { Entity } from "../../core/World";
import type { SimContext } from "../../resources/SimContext";
import { finiteArgs, guarded } from "../../utils/Decorators";

/** Single entry point for reducing health, so shields and credit are always applied. */
export class DamageService {
  constructor(private readonly ctx: SimContext) {}

  get world() {
    return this.ctx.world;
  }

  /** Returns the hp actually removed. */
  @guarded({ fallback: 0 })
  @finiteArgs
  apply(
    target: Entity,
    amount: number,
    source: Entity | null,
    tags: StrikeTag[] = [],
  ): number {
    const { world, match, bus } = this.ctx;
    if (!match.isCombatActive || amount <= 0 || !world.isAlive(target))
      return 0;
    const health = world.get(target, "health");
    const status = world.get(target, "status");
    const transform = world.get(target, "transform");
    if (!health || !transform || health.hp <= 0) return 0;

    let remaining = amount;
    let absorbed = 0;
    if (status && status.shield > 0) {
      absorbed = Math.min(status.shield, remaining);
      status.shield -= absorbed;
      remaining -= absorbed;
      if (status.shield <= 0) status.shieldTime = 0;
    }

    const lost = Math.min(health.hp, remaining);
    health.hp -= lost;
    if (source !== null && source !== target) {
      health.lastHitBy = source;
      health.lastHitAt = match.time;
    }

    bus.emit("damaged", {
      target,
      source,
      amount: lost,
      absorbed,
      tags,
      pos: { ...transform.pos },
    });
    return lost;
  }

  @guarded()
  heal(target: Entity, amount: number): void {
    const health = this.ctx.world.get(target, "health");
    if (health) health.hp = Math.min(health.max, health.hp + amount);
  }
}
