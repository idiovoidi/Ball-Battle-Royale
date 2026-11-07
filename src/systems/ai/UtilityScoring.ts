import type { EvadeMode, TacticId } from "../../components";
import type { Traits } from "../../config/Archetypes";
import type { Config } from "../../config/GameConfig";
import type { PickupKind } from "../../config/Pickups";
import { clamp01 } from "../../core/Vec2";
import type { Entity } from "../../core/World";
import type { Perception, SeenBall, SeenPickup } from "./Perception";

export interface Decision {
  tactic: TacticId;
  target: Entity | null;
  pickup: Entity | null;
  evadeMode: EvadeMode;
  score: number;
}

export interface DecisionInput {
  perception: Perception;
  traits: Traits;
  current: { tactic: TacticId; target: Entity | null; pickup: Entity | null };
  /** Attacker whose dash this ball has noticed, if any. */
  threat: SeenBall | null;
  abilities: { canBrace: boolean; canDodge: boolean };
  suddenDeath: boolean;
  /** 0..1 aggression multiplier that ramps up after the fight starts. */
  warmup: number;
  ai: Config["ai"];
  /** Returns noise in [-0.5, 0.5]. */
  noise: () => number;
}

/** Sudden death pushes everyone toward aggression. */
export function moodAdjustedTraits(
  traits: Traits,
  suddenDeath: boolean,
): Traits {
  if (!suddenDeath) return traits;
  return {
    ...traits,
    aggression: Math.max(traits.aggression, 0.85),
    caution: traits.caution * 0.5,
  };
}

export function scoreTarget(
  p: Perception,
  t: SeenBall,
  traits: Traits,
): number {
  const proximity = 1 - clamp01(t.dist / 16);
  const base = (0.25 + traits.aggression * 0.9) * (0.4 + proximity);
  const vulnerable = (1 - t.hpRatio) * (0.3 + traits.predation * 0.9);
  const ringout = clamp01(1 - t.edgeDist / 4) * (0.2 + traits.cunning);
  const thirdParty = t.engaged
    ? 0.35 * traits.cunning + 0.25 * traits.predation
    : 0;
  const stunned = t.stunned ? 0.25 + traits.predation * 0.2 : 0;
  const grudge = Math.min(1, t.grudge / 40) * traits.vengeance * 0.9;
  const bounty = t.isLeader ? 0.35 : 0;
  const braced = t.bracing ? -0.5 * (0.3 + traits.cunning) : 0;

  const strength =
    (p.self.hp * Math.sqrt(p.self.mass)) /
    Math.max(1, t.hp * Math.sqrt(t.mass));
  const fear =
    traits.caution * clamp01(1 - strength * 0.8) * 0.6 +
    traits.caution * (1 - p.self.hpRatio) * 0.5;

  return (
    base +
    vulnerable +
    ringout +
    thirdParty +
    stunned +
    grudge +
    bounty +
    braced -
    fear
  );
}

export function pickupValue(
  kind: PickupKind,
  p: Perception,
  traits: Traits,
): number {
  switch (kind) {
    case "heal":
      return (1 - p.self.hpRatio) * 1.6;
    case "shield":
      return p.self.shielded ? 0.1 : 0.45 + traits.caution * 0.4;
    case "spikes":
      return 0.4 + traits.aggression * 0.5;
    case "heavy":
      return 0.45 + traits.patience * 0.2;
    case "haste":
      return 0.4 + traits.reflex * 0.2 + traits.aggression * 0.2;
  }
}

export function scorePickup(
  p: Perception,
  pickup: SeenPickup,
  traits: Traits,
): number {
  if (pickup.warned) return -Infinity;
  const proximity = 1 - clamp01(pickup.dist / 16);
  const edgeRisk = pickup.edgeDist < 1.5 ? traits.caution * 0.5 : 0;
  return (
    traits.greed * 1.1 * pickupValue(pickup.kind, p, traits) * proximity +
    0.05 -
    edgeRisk
  );
}

export function chooseEvadeMode(
  input: Pick<DecisionInput, "perception" | "traits" | "threat" | "abilities">,
): EvadeMode {
  const { perception: p, traits, threat, abilities } = input;
  const close = threat !== null && threat.dist < 3.2;
  const nearEdge = p.self.edgeDist < 2.5;
  const brace = abilities.canBrace
    ? traits.patience * 0.8 +
      (close ? 0.3 : 0) +
      (nearEdge ? 0.4 : 0) +
      clamp01(p.self.mass - 1) * 0.4
    : -Infinity;
  const dodge = abilities.canDodge
    ? traits.reflex * 0.7 +
      traits.cunning * 0.3 +
      (close ? 0 : 0.25) -
      (nearEdge ? 0.3 : 0)
    : -Infinity;
  if (brace === -Infinity && dodge === -Infinity) return "sidestep";
  return brace >= dodge ? "brace" : "dodge";
}

/**
 * Utility AI: scores every option against the ball's personality and picks
 * the best, with hysteresis toward the current plan and chaos-driven noise.
 */
export function decide(input: DecisionInput): Decision {
  const { perception: p, current, ai, noise } = input;
  const traits = moodAdjustedTraits(input.traits, input.suddenDeath);
  const chaos = traits.chaos * 0.8;
  const options: Decision[] = [];
  const push = (
    tactic: TacticId,
    score: number,
    target: Entity | null = null,
    pickup: Entity | null = null,
  ) => {
    let s = score + noise() * chaos;
    if (
      tactic === current.tactic &&
      target === current.target &&
      pickup === current.pickup
    )
      s += ai.hysteresis;
    options.push({ tactic, target, pickup, evadeMode: "sidestep", score: s });
  };

  if (input.threat) {
    options.push({
      tactic: "evade",
      target: input.threat.e,
      pickup: null,
      evadeMode: chooseEvadeMode(input),
      score: 2 + traits.reflex * 0.5,
    });
  }

  const edgeDanger = clamp01(1 - p.self.edgeDist / ai.edgeComfort);
  push(
    "recenter",
    edgeDanger * (0.5 + traits.caution) +
      (p.self.onWarnedRing ? 1.8 : 0) +
      (p.self.edgeDist < 0 ? 2.5 : 0),
  );

  let danger = 0;
  for (const b of p.balls) {
    if (b.dist > 7) break;
    const relative =
      (b.hp * Math.sqrt(b.mass)) /
      Math.max(1, p.self.hp * Math.sqrt(p.self.mass));
    danger += Math.min(2, relative) * (1 - b.dist / 7);
  }
  push(
    "flee",
    traits.caution * (1.2 * (1 - p.self.hpRatio) + 0.35 * danger) -
      traits.aggression * 0.3,
  );

  for (const b of p.balls)
    push("hunt", scoreTarget(p, b, traits) * input.warmup, b.e);
  for (const pickup of p.pickups)
    push("collect", scorePickup(p, pickup, traits), null, pickup.e);

  if (p.balls.length > 0)
    push(
      "stalk",
      traits.patience * 0.5 + traits.caution * 0.2 + 0.05,
      p.balls[0].e,
    );
  push("wander", 0.12);

  return options.reduce((best, o) => (o.score > best.score ? o : best));
}
