import type { SimSystem } from "../../core/System";
import { lerpNum } from "../../core/Vec2";
import type { SimContext } from "../../resources/SimContext";
import { guarded } from "../../utils/Decorators";

/** Ticks status timers and derives body size/mass from growth and Heavy. */
export class StatusSystem implements SimSystem {
  readonly name = "status";

  constructor(private readonly ctx: SimContext) {}

  @guarded()
  update(dt: number): void {
    const { world, config } = this.ctx;
    const { combat, pickups } = config;

    for (const e of world.query("status", "body")) {
      const status = world.require(e, "status");
      const body = world.require(e, "body");

      status.stun = Math.max(0, status.stun - dt);
      status.heavy = Math.max(0, status.heavy - dt);
      status.haste = Math.max(0, status.haste - dt);
      if (status.shield > 0) {
        status.shieldTime -= dt;
        if (status.shieldTime <= 0) status.shield = 0;
      }

      const heavy = status.heavy > 0;
      const targetRadius =
        body.baseRadius *
        (1 + status.growth * combat.growthRadiusPerKill) *
        (heavy ? pickups.heavy.radiusMult : 1);
      body.radius = lerpNum(body.radius, targetRadius, Math.min(1, dt * 6));
      body.mass =
        body.baseMass *
        (1 + status.growth * combat.growthMassPerKill) *
        (heavy ? pickups.heavy.massMult : 1);
    }
  }
}
