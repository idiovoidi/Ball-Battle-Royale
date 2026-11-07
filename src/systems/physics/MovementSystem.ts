import type { SimSystem } from "../../core/System";
import {
  add,
  addScaled,
  angleDiff,
  angleOf,
  clampLength,
  isFiniteVec,
  len,
  scale,
  sub,
} from "../../core/Vec2";
import { PhysicsError } from "../../errors/GameErrors";
import type { SimContext } from "../../resources/SimContext";
import { guarded } from "../../utils/Decorators";
import { ErrorReporter } from "../../utils/ErrorReporter";
import { effectiveMaxSpeed, isStunned } from "../combat/Modifiers";

/**
 * Integrates ball motion on the arena plane plus a cosmetic vertical hop.
 * Steering accelerates toward the intended velocity; while moving faster
 * than max speed (after a hit) control authority drops, so knockback carries.
 */
export class MovementSystem implements SimSystem {
  readonly name = "movement";

  constructor(private readonly ctx: SimContext) {}

  @guarded()
  update(dt: number): void {
    const { world, config, bus, rng } = this.ctx;
    const phys = config.physics;

    for (const e of world.query("transform", "body", "mover")) {
      if (world.has(e, "falling")) continue;
      const t = world.require(e, "transform");
      const body = world.require(e, "body");
      const mover = world.require(e, "mover");
      const abilities = world.get(e, "abilities");
      const dashing = abilities?.dash.phase === "active";

      if (!dashing && !isStunned(world, e)) {
        const maxSpeed = effectiveMaxSpeed(world, e, config);
        const desired = scale(mover.dir, maxSpeed * mover.throttle);
        const speed = len(body.vel);
        let authority = body.accel * (t.grounded ? 1 : phys.airControl);
        if (speed > maxSpeed * 1.1) authority *= phys.overspeedControl;
        body.vel = add(
          body.vel,
          clampLength(sub(desired, body.vel), authority * dt),
        );
      }

      body.vel = scale(body.vel, Math.exp(-phys.drag * dt));
      body.vel = clampLength(body.vel, phys.maxSpeed);
      if (!isFiniteVec(body.vel)) {
        body.vel = { x: 0, z: 0 };
        ErrorReporter.report(
          new PhysicsError("Non-finite velocity reset", { entity: e }),
          this.name,
        );
      }
      t.pos = addScaled(t.pos, body.vel, dt);

      const faceTarget =
        mover.face ?? (len(body.vel) > 0.6 ? angleOf(body.vel) : t.facing);
      const turn = angleDiff(t.facing, faceTarget);
      const maxTurn = phys.turnRate * dt;
      t.facing += Math.max(-maxTurn, Math.min(maxTurn, turn));

      // Vertical: gravity, landing, and a little creature hop while moving.
      if (!t.grounded || t.y > 0) {
        t.vy -= phys.gravity * dt;
        t.y += t.vy * dt;
        if (t.y <= 0) {
          const impact = -t.vy;
          t.y = 0;
          t.vy = 0;
          t.grounded = true;
          if (impact > 2) bus.emit("landed", { entity: e, speed: impact });
        }
      } else {
        t.hopTimer -= dt;
        const moving = len(body.vel) > 1 || mover.throttle > 0.3;
        if (t.hopTimer <= 0 && moving && !abilities?.brace.active) {
          t.vy = phys.hopSpeed * rng.range(0.8, 1.1);
          t.grounded = false;
          t.hopTimer = rng.range(phys.hopInterval[0], phys.hopInterval[1]);
        }
      }
    }
  }
}
