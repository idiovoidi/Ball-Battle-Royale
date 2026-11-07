import type { StrikeTag } from "../../components";
import type { Config } from "../../config/GameConfig";
import { dot, fromAngle, type Vec2 } from "../../core/Vec2";

export interface Striker {
  /** Speed at which this ball is moving toward the other along the contact normal. */
  approachSpeed: number;
  mass: number;
  facing: number;
  dashing: boolean;
  spikes: boolean;
  bracing: boolean;
  rage: boolean;
}

export interface StrikeResult {
  damage: number;
  /** Extra delta-v applied to the defender along the normal. */
  knockback: number;
  /** Extra delta-v applied back to the attacker (bracing recoil). */
  recoil: number;
  defenderStun: number;
  attackerStun: number;
  tags: StrikeTag[];
}

export const NO_STRIKE: StrikeResult = Object.freeze({
  damage: 0,
  knockback: 0,
  recoil: 0,
  defenderStun: 0,
  attackerStun: 0,
  tags: [],
}) as StrikeResult;

/**
 * Resolves one direction of a collision: how hard `attacker` hits `defender`.
 * `normal` points from attacker to defender.
 *
 * Rules:
 * - Damage scales with approach speed and the attacker's mass, so whoever
 *   commits harder to the collision deals more and takes less.
 * - Dashes and spikes amplify damage; dashes also amplify knockback.
 * - Hitting a ball from behind is a backstab.
 * - A braced ball facing the hit blocks most damage and knocks the attacker back.
 */
export function resolveStrike(
  attacker: Striker,
  defender: Striker,
  normal: Vec2,
  combat: Config["combat"],
): StrikeResult {
  const speed = attacker.approachSpeed;
  if (speed < combat.minStrikeSpeed) return NO_STRIKE;

  const tags: StrikeTag[] = [];
  let mult = 1;
  let knockMult = 1;

  if (attacker.dashing) {
    mult *= combat.dashDamageMult;
    knockMult *= combat.dashKnockMult;
    tags.push("dash");
  }
  if (attacker.spikes) {
    mult *= combat.spikesMult;
    tags.push("spikes");
  }
  if (attacker.rage) {
    mult *= combat.rageMult;
    tags.push("rage");
  }

  const defenderFacing = fromAngle(defender.facing);
  // Normal points attacker -> defender; defender facing along it means it faces away.
  const facingAway = dot(defenderFacing, normal);
  const blocked = defender.bracing && -facingAway > combat.braceFrontDot;

  if (!blocked && facingAway > combat.backstabDot) {
    mult *= combat.backstabMult;
    tags.push("backstab");
  }

  let recoil = 0;
  let attackerStun = 0;
  if (blocked) {
    mult *= combat.braceDamageMult;
    knockMult *= 0.3;
    recoil = speed * combat.braceRecoilPerSpeed;
    attackerStun = combat.braceRecoilStun;
    tags.push("blocked");
  }

  const massFactor =
    (attacker.mass / combat.referenceMass) ** combat.massDamageExponent;
  const effectiveSpeed = speed - combat.strikeSpeedOffset;
  const damage =
    combat.damagePerSpeed *
    effectiveSpeed ** combat.speedExponent *
    massFactor *
    mult;
  const knockback =
    speed *
    combat.knockbackPerSpeed *
    knockMult *
    Math.sqrt(attacker.mass / defender.mass);
  const defenderStun =
    damage >= combat.stunThreshold
      ? Math.min(combat.maxStun, damage * combat.stunPerDamage)
      : 0;

  return { damage, knockback, recoil, defenderStun, attackerStun, tags };
}
