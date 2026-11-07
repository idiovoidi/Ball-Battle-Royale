import type { SimSystem } from "../../core/System";
import { scale } from "../../core/Vec2";
import type { SimContext } from "../../resources/SimContext";
import { guarded } from "../../utils/Decorators";
import { cooldownMult, dashSpeed } from "./Modifiers";

/** Advances ability timers, drives dash velocity and regenerates stamina. */
export class AbilitySystem implements SimSystem {
  readonly name = "abilities";

  constructor(private readonly ctx: SimContext) {}

  @guarded()
  update(dt: number): void {
    const { world, config, bus } = this.ctx;
    const { dash: dashCfg } = config.abilities;

    for (const e of world.query("abilities", "stamina", "body")) {
      const abilities = world.require(e, "abilities");
      const stamina = world.require(e, "stamina");
      const body = world.require(e, "body");
      const { dash, brace, dodge } = abilities;

      dash.cooldown = Math.max(0, dash.cooldown - dt);
      brace.cooldown = Math.max(0, brace.cooldown - dt);
      dodge.cooldown = Math.max(0, dodge.cooldown - dt);
      dodge.t = Math.max(0, dodge.t - dt);

      if (dash.phase === "windup") {
        dash.t -= dt;
        if (dash.t <= 0) {
          dash.phase = "active";
          dash.t = dashCfg.duration;
          bus.emit("dashStarted", { entity: e, dir: dash.dir });
        }
      } else if (dash.phase === "active") {
        body.vel = scale(dash.dir, dashSpeed(body.baseMass, config));
        dash.t -= dt;
        if (dash.t <= 0) {
          dash.phase = "ready";
          dash.cooldown = dashCfg.cooldown * cooldownMult(world, e, config);
          body.vel = scale(body.vel, dashCfg.exitSpeedMult);
        }
      }

      if (brace.active) {
        brace.t -= dt;
        if (brace.t <= 0) {
          brace.active = false;
          brace.cooldown =
            config.abilities.brace.cooldown * cooldownMult(world, e, config);
        }
      }

      const regen =
        brace.active || dash.phase !== "ready"
          ? stamina.regen * 0.3
          : stamina.regen;
      stamina.value = Math.min(stamina.max, stamina.value + regen * dt);
    }
  }
}
