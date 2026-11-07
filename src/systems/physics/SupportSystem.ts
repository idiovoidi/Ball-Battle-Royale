import type { SimSystem } from "../../core/System";
import { addScaled, len, scale } from "../../core/Vec2";
import type { SimContext } from "../../resources/SimContext";
import { guarded } from "../../utils/Decorators";
import type { AbilityService } from "../combat/AbilityService";

/**
 * Checks whether each ball still has platform beneath it. Balls that lose
 * support start tumbling into the void (a ring-out once the fall completes).
 */
export class SupportSystem implements SimSystem {
  readonly name = "support";

  constructor(
    private readonly ctx: SimContext,
    private readonly abilities: AbilityService,
  ) {}

  @guarded()
  update(dt: number): void {
    const { world, arena, config, bus } = this.ctx;

    for (const e of world.query("transform", "body", "health")) {
      const t = world.require(e, "transform");
      const body = world.require(e, "body");
      const falling = world.get(e, "falling");

      if (falling) {
        falling.t += dt;
        t.vy -= config.physics.gravity * dt;
        t.y += t.vy * dt;
        t.pos = addScaled(t.pos, body.vel, dt);
        body.vel = scale(body.vel, Math.exp(-0.4 * dt));
        continue;
      }

      if (t.y > 0.4) continue;
      const d = len(t.pos);
      const lean = body.radius * config.arena.fallLeniency;
      const probe = d > lean ? scale(t.pos, (d - lean) / d) : t.pos;
      if (arena.isSolidAt(probe)) continue;

      world.add(e, "falling", { t: 0 });
      t.grounded = false;
      t.vy = Math.min(t.vy, 0);
      const mover = world.get(e, "mover");
      if (mover) mover.throttle = 0;
      this.abilities.endDash(e);
      bus.emit("fallStarted", { entity: e });
    }
  }
}
