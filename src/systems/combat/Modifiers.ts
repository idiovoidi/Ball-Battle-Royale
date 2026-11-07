import type { GameWorld } from "../../components";
import type { Config } from "../../config/GameConfig";
import type { Entity } from "../../core/World";

/** Derived stats computed from base components plus active statuses/abilities. */

export function effectiveMass(
  world: GameWorld,
  e: Entity,
  config: Config,
): number {
  const body = world.require(e, "body");
  const bracing = world.get(e, "abilities")?.brace.active ?? false;
  return body.mass * (bracing ? config.combat.braceMassMult : 1);
}

export function effectiveMaxSpeed(
  world: GameWorld,
  e: Entity,
  config: Config,
): number {
  const body = world.require(e, "body");
  const status = world.get(e, "status");
  const abilities = world.get(e, "abilities");
  let speed = body.maxSpeed;
  if (status && status.haste > 0) speed *= config.pickups.haste.speedMult;
  if (abilities?.brace.active) speed *= config.abilities.brace.speedMult;
  if (abilities?.dash.phase === "windup")
    speed *= config.abilities.windupSpeedMult;
  return speed;
}

export function dashSpeed(baseMass: number, config: Config): number {
  const { dash } = config.abilities;
  return (
    dash.speed * (config.combat.referenceMass / baseMass) ** dash.massExponent
  );
}

export function isStunned(world: GameWorld, e: Entity): boolean {
  return (world.get(e, "status")?.stun ?? 0) > 0;
}

export function cooldownMult(
  world: GameWorld,
  e: Entity,
  config: Config,
): number {
  const status = world.get(e, "status");
  let mult = 1;
  if (status && status.haste > 0) mult *= config.pickups.haste.cooldownMult;
  if (status?.rage) mult *= config.suddenDeath.rageCooldownMult;
  return mult;
}
