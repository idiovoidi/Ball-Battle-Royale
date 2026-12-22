import type { TacticId } from "../../components";
import type { Traits } from "../../config/Archetypes";
import type { SimSystem } from "../../core/System";
import {
  add,
  addScaled,
  dot,
  len,
  normalize,
  scale,
  type Vec2,
} from "../../core/Vec2";
import type { Entity } from "../../core/World";
import type { SimContext } from "../../resources/SimContext";
import { guarded } from "../../utils/Decorators";
import type { AbilityService } from "../combat/AbilityService";
import { TEAMMATES, teammateSeparation } from "../match/Teams";
import { edgeAvoidance } from "./Steering";
import { createTacticRegistry, type Tactic } from "./tactics";

/** Runs each ball's current tactic every tick and layers on teammate spacing and edge avoidance. */
export class TacticSystem implements SimSystem {
  readonly name = "tactics";
  private readonly tactics: Record<TacticId, Tactic> = createTacticRegistry();

  constructor(
    private readonly ctx: SimContext,
    private readonly abilities: AbilityService,
  ) {}

  @guarded()
  update(dt: number): void {
    const { world, arena, config } = this.ctx;
    const safeRadius = arena.safeRadius();

    for (const e of world.query(
      "brain",
      "mover",
      "transform",
      "body",
      "personality",
    )) {
      if (world.has(e, "falling")) continue;
      const brain = world.require(e, "brain");
      const mover = world.require(e, "mover");
      const t = world.require(e, "transform");
      const traits = world.require(e, "personality").traits;
      const tactic = this.tactics[brain.tactic];

      const keep = tactic.execute({
        sim: this.ctx,
        abilities: this.abilities,
        e,
        dt,
        t,
        body: world.require(e, "body"),
        mover,
        brain,
        traits,
        safeRadius,
      });
      if (!keep) brain.thinkIn = 0;

      if (!this.abilities.isDashing(e)) {
        const apart = teammateSeparation(
          world,
          e,
          t.pos,
          world.require(e, "body").radius,
        );
        if (apart.x !== 0 || apart.z !== 0)
          mover.dir = normalize(
            add(mover.dir, scale(apart, TEAMMATES.spacingWeight)),
          );
      }

      if (tactic.avoidEdges && !this.abilities.isDashing(e)) {
        const push = edgeAvoidance(t.pos, safeRadius, config.ai.edgeComfort);
        mover.dir = normalize(
          add(mover.dir, scale(push, 0.6 + traits.caution * 1.6)),
        );
      }
      this.edgeRecovery(e, t.pos, traits, safeRadius);
    }
  }

  /**
   * Reflexive save: a ball sliding off the edge burns a dodge back toward the
   * centre. Only alert personalities do it, and never while stunned, so
   * ring-outs come from stun + knockback combos rather than single bumps.
   */
  private edgeRecovery(
    e: Entity,
    pos: Vec2,
    traits: Traits,
    safeRadius: number,
  ): void {
    const { world, config } = this.ctx;
    if (traits.reflex * 0.6 + traits.caution * 0.4 < 0.4) return;
    if (this.abilities.isDashing(e) || !this.abilities.canDodge(e)) return;
    const vel = world.require(e, "body").vel;
    const d = len(pos);
    if (d < 1e-3) return;
    const outward = scale(pos, 1 / d);
    if (dot(vel, outward) < 2) return;
    const stopAt = addScaled(pos, vel, 1 / config.physics.drag);
    if (len(stopAt) < safeRadius - 0.2) return;
    if (this.abilities.tryDodge(e, scale(outward, -1))) {
      world.require(e, "brain").intent = { icon: "🪂", text: "Clutch save!" };
    }
  }
}
