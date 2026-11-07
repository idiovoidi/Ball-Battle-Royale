import type { SimSystem } from "../../core/System";
import type { Entity } from "../../core/World";
import type { EliminationCause } from "../../events/GameEvents";
import type { SimContext } from "../../resources/SimContext";
import { guarded } from "../../utils/Decorators";
import type { DamageService } from "./DamageService";

/** Removes knocked-out and fallen balls, assigns kill credit and rewards killers. */
export class EliminationSystem implements SimSystem {
  readonly name = "elimination";

  constructor(
    private readonly ctx: SimContext,
    private readonly damage: DamageService,
  ) {}

  @guarded()
  update(): void {
    const { world, config } = this.ctx;
    for (const e of world.query("health", "transform")) {
      const health = world.require(e, "health");
      const falling = world.get(e, "falling");
      if (falling && falling.t >= config.arena.fallDuration)
        this.eliminate(e, "ringout");
      else if (!falling && health.hp <= 0)
        this.eliminate(e, this.knockoutCause(e));
    }
  }

  private knockoutCause(e: Entity): EliminationCause {
    const { match } = this.ctx;
    return match.phase === "suddenDeath" && this.creditedKiller(e) === null
      ? "decay"
      : "knockout";
  }

  private creditedKiller(e: Entity): Entity | null {
    const health = this.ctx.world.require(e, "health");
    const recent =
      this.ctx.match.time - health.lastHitAt <=
      this.ctx.config.match.killCreditWindow;
    return health.lastHitBy !== null && recent ? health.lastHitBy : null;
  }

  private eliminate(victim: Entity, cause: EliminationCause): void {
    const { world, match, bus, config } = this.ctx;
    const killer = this.creditedKiller(victim);
    const placement = match.aliveCount;
    match.aliveCount = Math.max(0, match.aliveCount - 1);

    if (
      killer !== null &&
      world.isAlive(killer) &&
      !world.has(killer, "falling")
    ) {
      const health = world.get(killer, "health");
      const status = world.get(killer, "status");
      if (health)
        this.damage.heal(killer, health.max * config.combat.killHealRatio);
      if (status)
        status.growth = Math.min(
          config.combat.maxGrowthStacks,
          status.growth + 1,
        );
    }

    bus.emit("eliminated", {
      victim,
      killer,
      cause,
      pos: { ...world.require(victim, "transform").pos },
      placement,
    });
    world.destroy(victim);
  }
}
