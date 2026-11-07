import type { Brain, Emotion } from "../../components";
import type { SimSystem } from "../../core/System";
import {
  clamp01,
  dot,
  fromAngle,
  lerpNum,
  normalize,
  sub,
} from "../../core/Vec2";
import type { Entity } from "../../core/World";
import type { GameEvents } from "../../events/GameEvents";
import type { SimContext } from "../../resources/SimContext";
import { guarded } from "../../utils/Decorators";
import type { AbilityService } from "../combat/AbilityService";
import { isStunned } from "../combat/Modifiers";
import { isInDashLane, perceive } from "./Perception";
import { decide } from "./UtilityScoring";

/**
 * Decides each ball's tactic on a personality-dependent think interval,
 * reacts to telegraphed dashes, tracks grudges and derives emotions.
 */
export class BrainSystem implements SimSystem {
  readonly name = "brain";
  private readonly unsubscribers: (() => void)[] = [];

  constructor(
    private readonly ctx: SimContext,
    private readonly abilities: AbilityService,
  ) {
    const { bus } = ctx;
    this.unsubscribers.push(
      bus.on("dashTelegraph", (e) => this.onDashTelegraph(e)),
      bus.on("damaged", (e) => this.onDamaged(e)),
      bus.on("eliminated", (e) => this.onEliminated(e)),
      bus.on("pickupCollected", (e) => this.onPickupCollected(e)),
    );
  }

  @guarded()
  update(dt: number): void {
    const { world, match, config } = this.ctx;
    const decay = Math.exp(-config.combat.grudgeDecayPerSecond * dt);

    for (const e of world.query("brain", "personality", "transform")) {
      const brain = world.require(e, "brain");
      brain.tacticTime += dt;
      brain.thinkIn -= dt;
      brain.moodTimer = Math.max(0, brain.moodTimer - dt);
      if (brain.moodTimer <= 0) brain.moodOverride = null;
      brain.grudges.forEach((value, other) => {
        const next = value * decay;
        if (next < 1) brain.grudges.delete(other);
        else brain.grudges.set(other, next);
      });

      if (match.phase === "intro") {
        this.setTactic(brain, "idle", null);
      } else if (match.phase === "finished") {
        this.setTactic(brain, e === match.winner ? "celebrate" : "idle", null);
      } else if (world.has(e, "falling")) {
        brain.intent = { icon: "😱", text: "Falling!" };
      } else if (brain.thinkIn <= 0) {
        this.think(e, brain);
      }
      brain.emotion = this.deriveEmotion(e, brain);
    }
  }

  private setTactic(
    brain: Brain,
    tactic: Brain["tactic"],
    target: Entity | null,
  ): void {
    if (brain.tactic !== tactic || brain.target !== target)
      brain.tacticTime = 0;
    brain.tactic = tactic;
    brain.target = target;
  }

  @guarded()
  private think(e: Entity, brain: Brain): void {
    const { world, config, rng, match } = this.ctx;
    const traits = world.require(e, "personality").traits;
    const perception = perceive(this.ctx, e);

    let threat = null;
    if (brain.threat !== null) {
      const active =
        this.abilities.isWindingUp(brain.threat) ||
        this.abilities.isDashing(brain.threat);
      threat = active
        ? (perception.balls.find((b) => b.e === brain.threat) ?? null)
        : null;
      if (!threat && brain.tactic !== "evade") brain.threat = null;
    }

    const decision = decide({
      perception,
      traits,
      current: {
        tactic: brain.tactic,
        target: brain.target,
        pickup: brain.pickup,
      },
      threat,
      abilities: {
        canBrace: this.abilities.canBrace(e),
        canDodge: this.abilities.canDodge(e),
      },
      suddenDeath: match.phase === "suddenDeath",
      warmup: lerpNum(
        config.ai.warmupFloor,
        1,
        clamp01(match.battleTime / config.ai.warmupDuration),
      ),
      ai: config.ai,
      noise: () => rng.next() - 0.5,
    });

    this.setTactic(brain, decision.tactic, decision.target);
    if (brain.pickup !== decision.pickup) brain.tacticTime = 0;
    brain.pickup = decision.pickup;
    if (decision.tactic === "evade") {
      brain.evadeMode = decision.evadeMode;
      brain.threat = decision.target;
    }

    const [slow, fast] = config.ai.thinkInterval;
    brain.thinkIn = lerpNum(slow, fast, traits.reflex) * rng.range(0.85, 1.15);
  }

  private deriveEmotion(e: Entity, brain: Brain): Emotion {
    const { world, match } = this.ctx;
    if (isStunned(world, e)) return "dizzy";
    if (brain.moodOverride) return brain.moodOverride;
    const health = world.get(e, "health");
    const hpRatio = health ? health.hp / health.max : 1;
    if (
      brain.tactic === "flee" ||
      brain.tactic === "evade" ||
      (hpRatio < 0.3 && brain.tactic !== "hunt")
    ) {
      return "scared";
    }
    if (brain.tactic === "celebrate") return "happy";
    if (brain.tactic === "hunt") {
      const grudge =
        brain.target !== null && (brain.grudges.get(brain.target) ?? 0) > 15;
      const rage = world.get(e, "status")?.rage ?? false;
      const aggression = world.get(e, "personality")?.traits.aggression ?? 0;
      if (grudge || rage || aggression > 0.75) return "angry";
    }
    if (match.killLeader === e) return "smug";
    return "focused";
  }

  private onDashTelegraph({
    entity: attacker,
    dir,
    pos,
  }: GameEvents["dashTelegraph"]): void {
    const { world, config, rng } = this.ctx;
    const attackerRadius = world.get(attacker, "body")?.radius ?? 0.7;
    const range =
      config.abilities.dash.speed * config.abilities.dash.duration + 4;

    for (const e of world.query("brain", "transform", "body", "personality")) {
      if (e === attacker || world.has(e, "falling")) continue;
      const t = world.require(e, "transform");
      const lane = attackerRadius + world.require(e, "body").radius + 0.5;
      if (!isInDashLane(pos, dir, t.pos, lane, range)) continue;

      const traits = world.require(e, "personality").traits;
      const facingAttacker =
        dot(fromAngle(t.facing), normalize(sub(pos, t.pos))) > 0.3;
      const noticeChance =
        0.2 + traits.reflex * 0.7 + (facingAttacker ? 0.1 : 0);
      if (!rng.chance(noticeChance)) continue;

      const brain = world.require(e, "brain");
      brain.threat = attacker;
      const [slow, fast] = config.ai.reactionTime;
      brain.thinkIn = Math.min(
        brain.thinkIn,
        lerpNum(slow, fast, traits.reflex),
      );
    }
  }

  private onDamaged({ target, source, amount }: GameEvents["damaged"]): void {
    const brain = this.ctx.world.get(target, "brain");
    if (!brain) return;
    if (source !== null && source !== target) {
      brain.grudges.set(source, (brain.grudges.get(source) ?? 0) + amount);
    }
    if (amount >= 8) {
      brain.moodOverride = "hurt";
      brain.moodTimer = 0.45;
    }
  }

  private onEliminated({ victim, killer }: GameEvents["eliminated"]): void {
    const { world } = this.ctx;
    for (const e of world.query("brain")) {
      const brain = world.require(e, "brain");
      brain.grudges.delete(victim);
      if (brain.target === victim || brain.threat === victim) {
        brain.threat = brain.threat === victim ? null : brain.threat;
        brain.thinkIn = 0;
      }
    }
    const killerBrain =
      killer !== null ? world.get(killer, "brain") : undefined;
    if (killerBrain) {
      killerBrain.moodOverride = "happy";
      killerBrain.moodTimer = 2.5;
    }
  }

  private onPickupCollected({
    pickup,
    collector,
  }: GameEvents["pickupCollected"]): void {
    const { world } = this.ctx;
    for (const e of world.query("brain")) {
      const brain = world.require(e, "brain");
      if (brain.pickup === pickup) brain.thinkIn = 0;
    }
    const brain = world.get(collector, "brain");
    if (brain) {
      brain.moodOverride = "happy";
      brain.moodTimer = 1.2;
    }
  }

  dispose(): void {
    this.unsubscribers.forEach((u) => u());
  }
}
