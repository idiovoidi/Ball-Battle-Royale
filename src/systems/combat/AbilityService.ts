import { addScaled, angleOf, normalize, type Vec2 } from "../../core/Vec2";
import type { Entity } from "../../core/World";
import type { SimContext } from "../../resources/SimContext";
import { guarded, requireEntity } from "../../utils/Decorators";
import { cooldownMult, isStunned } from "./Modifiers";

/**
 * Activation rules for the three tactical abilities:
 * - Dash: telegraphed wind-up, then a high-speed charge. Beats idle/moving targets.
 * - Brace: become heavy and block frontal hits, recoiling attackers. Beats dashes.
 * - Dodge: instant sidestep burst. Beats a telegraphed dash if timed well.
 */
export class AbilityService {
  constructor(private readonly ctx: SimContext) {}

  get world() {
    return this.ctx.world;
  }

  private canAct(e: Entity, cost: number): boolean {
    const { world, match } = this.ctx;
    if (!match.isCombatActive || world.has(e, "falling") || isStunned(world, e))
      return false;
    const stamina = world.get(e, "stamina");
    const abilities = world.get(e, "abilities");
    if (!stamina || !abilities || stamina.value < cost) return false;
    return abilities.dash.phase === "ready" && !abilities.brace.active;
  }

  private spend(e: Entity, cost: number): void {
    const stamina = this.world.require(e, "stamina");
    stamina.value = Math.max(0, stamina.value - cost);
  }

  canDash(e: Entity): boolean {
    const { dash } = this.ctx.config.abilities;
    const abilities = this.world.get(e, "abilities");
    return (
      !!abilities && abilities.dash.cooldown <= 0 && this.canAct(e, dash.cost)
    );
  }

  @guarded({ fallback: false })
  @requireEntity()
  tryDash(e: Entity, dir: Vec2): boolean {
    if (!this.canDash(e)) return false;
    const abilities = this.world.require(e, "abilities");
    abilities.dash.phase = "windup";
    abilities.dash.t = this.ctx.config.abilities.dash.windup;
    abilities.dash.dir = normalize(dir);
    this.spend(e, this.ctx.config.abilities.dash.cost);
    const transform = this.world.require(e, "transform");
    transform.facing = angleOf(abilities.dash.dir);
    this.ctx.bus.emit("dashTelegraph", {
      entity: e,
      dir: abilities.dash.dir,
      pos: { ...transform.pos },
    });
    return true;
  }

  /** Re-aim a dash during its wind-up. */
  aimDash(e: Entity, dir: Vec2): void {
    const abilities = this.world.get(e, "abilities");
    if (abilities?.dash.phase === "windup") abilities.dash.dir = normalize(dir);
  }

  canBrace(e: Entity): boolean {
    const { brace } = this.ctx.config.abilities;
    const abilities = this.world.get(e, "abilities");
    return (
      !!abilities && abilities.brace.cooldown <= 0 && this.canAct(e, brace.cost)
    );
  }

  @guarded({ fallback: false })
  @requireEntity()
  tryBrace(e: Entity, facing: number): boolean {
    if (!this.canBrace(e)) return false;
    const { brace } = this.ctx.config.abilities;
    const abilities = this.world.require(e, "abilities");
    abilities.brace.active = true;
    abilities.brace.t = brace.duration;
    this.spend(e, brace.cost);
    this.world.require(e, "transform").facing = facing;
    this.ctx.bus.emit("braced", { entity: e });
    return true;
  }

  canDodge(e: Entity): boolean {
    const { dodge } = this.ctx.config.abilities;
    const abilities = this.world.get(e, "abilities");
    return (
      !!abilities && abilities.dodge.cooldown <= 0 && this.canAct(e, dodge.cost)
    );
  }

  @guarded({ fallback: false })
  @requireEntity()
  tryDodge(e: Entity, dir: Vec2): boolean {
    if (!this.canDodge(e)) return false;
    const { dodge } = this.ctx.config.abilities;
    const abilities = this.world.require(e, "abilities");
    const body = this.world.require(e, "body");
    const transform = this.world.require(e, "transform");
    const d = normalize(dir);
    abilities.dodge.t = dodge.duration;
    abilities.dodge.cooldown =
      dodge.cooldown * cooldownMult(this.world, e, this.ctx.config);
    body.vel = addScaled(body.vel, d, dodge.impulse);
    transform.vy = Math.max(transform.vy, 3);
    transform.grounded = false;
    this.spend(e, dodge.cost);
    this.ctx.bus.emit("dodged", { entity: e, dir: d });
    return true;
  }

  /** Ends an active dash early (e.g. after connecting). */
  endDash(e: Entity): void {
    const abilities = this.world.get(e, "abilities");
    if (!abilities || abilities.dash.phase === "ready") return;
    abilities.dash.phase = "ready";
    abilities.dash.t = 0;
    abilities.dash.cooldown =
      this.ctx.config.abilities.dash.cooldown *
      cooldownMult(this.world, e, this.ctx.config);
  }

  isDashing(e: Entity): boolean {
    return this.world.get(e, "abilities")?.dash.phase === "active";
  }

  isWindingUp(e: Entity): boolean {
    return this.world.get(e, "abilities")?.dash.phase === "windup";
  }

  isBracing(e: Entity): boolean {
    return this.world.get(e, "abilities")?.brace.active ?? false;
  }
}
