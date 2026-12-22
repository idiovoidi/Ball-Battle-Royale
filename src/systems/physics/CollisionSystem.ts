import type { StrikeTag } from "../../components";
import type { SimSystem } from "../../core/System";
import {
  add,
  addScaled,
  dot,
  len,
  lerp,
  scale,
  sub,
  type Vec2,
} from "../../core/Vec2";
import type { Entity } from "../../core/World";
import type { SimContext } from "../../resources/SimContext";
import { guarded } from "../../utils/Decorators";
import type { AbilityService } from "../combat/AbilityService";
import type { DamageService } from "../combat/DamageService";
import { resolveStrike, type Striker } from "../combat/DamageModel";
import { effectiveMass } from "../combat/Modifiers";
import { TEAMMATES, sameTeam } from "../match/Teams";

/**
 * Ball-vs-ball and ball-vs-bumper collisions. Each ball-vs-ball contact is
 * resolved as an elastic impulse plus two strikes (A->B and B->A) that add
 * damage, knockback, stun and recoil on top.
 */
export class CollisionSystem implements SimSystem {
  readonly name = "collision";
  private readonly pairCooldowns = new Map<string, number>();

  constructor(
    private readonly ctx: SimContext,
    private readonly damage: DamageService,
    private readonly abilities: AbilityService,
  ) {}

  @guarded()
  update(dt: number): void {
    const { world } = this.ctx;
    for (const [key, t] of this.pairCooldowns) {
      if (t - dt <= 0) this.pairCooldowns.delete(key);
      else this.pairCooldowns.set(key, t - dt);
    }

    const balls = world
      .query("transform", "body", "health")
      .filter((e) => !world.has(e, "falling"));
    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        this.collideBalls(balls[i], balls[j]);
      }
    }

    const bumpers = world.query("transform", "bumper");
    for (const ball of balls) {
      for (const bumper of bumpers) this.collideBumper(ball, bumper);
    }
  }

  private striker(e: Entity, approachSpeed: number): Striker {
    const { world, config } = this.ctx;
    const status = world.get(e, "status");
    return {
      approachSpeed,
      mass: effectiveMass(world, e, config),
      facing: world.require(e, "transform").facing,
      dashing: this.abilities.isDashing(e),
      spikes: (status?.spikes ?? 0) > 0,
      bracing: this.abilities.isBracing(e),
      rage: status?.rage ?? false,
    };
  }

  private collideBalls(a: Entity, b: Entity): void {
    const { world, config, bus } = this.ctx;
    const ta = world.require(a, "transform");
    const tb = world.require(b, "transform");
    const ba = world.require(a, "body");
    const bb = world.require(b, "body");

    const delta = sub(tb.pos, ta.pos);
    const d = len(delta);
    const minDist = ba.radius + bb.radius;
    if (d >= minDist) return;

    const n: Vec2 = d > 1e-5 ? scale(delta, 1 / d) : { x: 1, z: 0 };
    const ma = effectiveMass(world, a, config);
    const mb = effectiveMass(world, b, config);
    const invA = 1 / ma;
    const invB = 1 / mb;

    // Positional correction, split by inverse mass.
    const overlap = minDist - d;
    ta.pos = addScaled(ta.pos, n, (-overlap * invA) / (invA + invB));
    tb.pos = addScaled(tb.pos, n, (overlap * invB) / (invA + invB));

    const closing = dot(sub(ba.vel, bb.vel), n);
    if (closing <= 0) return;

    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    // Teammates only nudge each other apart: no strike, no rebound.
    const teammates = sameTeam(world, a, b);
    const onCooldown = this.pairCooldowns.has(key) || teammates;

    const approachA = Math.max(0, dot(ba.vel, n));
    const approachB = Math.max(0, -dot(bb.vel, n));
    const strikeAB = onCooldown
      ? null
      : resolveStrike(
          this.striker(a, approachA),
          this.striker(b, approachB),
          n,
          config.combat,
        );
    const strikeBA = onCooldown
      ? null
      : resolveStrike(
          this.striker(b, approachB),
          this.striker(a, approachA),
          scale(n, -1),
          config.combat,
        );

    // Elastic impulse.
    const j = teammates
      ? (TEAMMATES.bumpScale * closing) / (invA + invB)
      : ((1 + config.physics.restitution) * closing) / (invA + invB);
    ba.vel = addScaled(ba.vel, n, -j * invA);
    bb.vel = addScaled(bb.vel, n, j * invB);

    if (!strikeAB || !strikeBA) return;
    if (strikeAB.damage <= 0 && strikeBA.damage <= 0) return;
    this.pairCooldowns.set(key, config.combat.pairCooldown);

    // Extra knockback/recoil on top of the elastic response. Knockback starts
    // softer so the opening seconds are fights, not a wave of ring-outs.
    const knock = this.openingKnockbackScale();
    bb.vel = addScaled(bb.vel, n, strikeAB.knockback * knock + strikeBA.recoil);
    ba.vel = addScaled(
      ba.vel,
      n,
      -(strikeBA.knockback * knock + strikeAB.recoil),
    );

    const sa = world.get(a, "status");
    const sb = world.get(b, "status");
    if (sb)
      sb.stun = Math.max(sb.stun, strikeAB.defenderStun, strikeBA.attackerStun);
    if (sa)
      sa.stun = Math.max(sa.stun, strikeBA.defenderStun, strikeAB.attackerStun);
    if (sa && strikeAB.tags.includes("spikes"))
      sa.spikes = Math.max(0, sa.spikes - 1);
    if (sb && strikeBA.tags.includes("spikes"))
      sb.spikes = Math.max(0, sb.spikes - 1);

    const pop = (speed: number) =>
      Math.min(config.combat.maxPop, speed * config.combat.popPerSpeed);
    tb.vy = Math.max(tb.vy, pop(approachA));
    ta.vy = Math.max(ta.vy, pop(approachB));
    tb.grounded = tb.vy <= 0 && tb.grounded;
    ta.grounded = ta.vy <= 0 && ta.grounded;

    if (this.abilities.isDashing(a)) this.abilities.endDash(a);
    if (this.abilities.isDashing(b)) this.abilities.endDash(b);

    const attacker = approachA >= approachB ? a : b;
    const tags: StrikeTag[] = [
      ...new Set([...strikeAB.tags, ...strikeBA.tags]),
    ];
    bus.emit("impact", {
      a,
      b,
      attacker,
      point: lerp(ta.pos, tb.pos, ba.radius / minDist),
      strength: closing,
      tags,
    });

    this.damage.apply(b, strikeAB.damage, a, strikeAB.tags);
    this.damage.apply(a, strikeBA.damage, b, strikeBA.tags);
  }

  private collideBumper(ball: Entity, bumper: Entity): void {
    const { world, config, bus } = this.ctx;
    const t = world.require(ball, "transform");
    const body = world.require(ball, "body");
    const bumperPos = world.require(bumper, "transform").pos;
    const def = world.require(bumper, "bumper");

    const delta = sub(t.pos, bumperPos);
    const d = len(delta);
    const minDist = body.radius + def.radius;
    if (d >= minDist) return;

    const n: Vec2 = d > 1e-5 ? scale(delta, 1 / d) : { x: 1, z: 0 };
    t.pos = add(bumperPos, scale(n, minDist + 0.01));
    const vn = dot(body.vel, n);
    if (vn < def.power) body.vel = addScaled(body.vel, n, def.power - vn);
    t.vy = Math.max(t.vy, 4);
    t.grounded = false;
    if (this.abilities.isDashing(ball)) this.abilities.endDash(ball);
    const status = world.get(ball, "status");
    if (status) status.stun = Math.max(status.stun, config.arena.bumpers.stun);
    bus.emit("bumperHit", {
      bumper,
      ball,
      point: addScaled(bumperPos, n, def.radius),
    });
  }

  private openingKnockbackScale(): number {
    const { match, config } = this.ctx;
    const { openingKnockbackMult, openingKnockbackRamp } = config.combat;
    const t = Math.min(1, Math.max(0, match.battleTime / openingKnockbackRamp));
    return openingKnockbackMult + (1 - openingKnockbackMult) * t;
  }
}
