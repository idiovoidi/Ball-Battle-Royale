import { InvalidConfigValueError } from "../errors/GameErrors";

export interface RingDef {
  inner: number;
  outer: number;
  segments: number;
}

export interface CollapseStep {
  ring: number;
  /** Battle time (seconds) when the ring starts collapsing. */
  at: number;
}

/** Every tunable number in the game lives here. Units: metres, seconds. */
export const GameConfig = {
  sim: {
    stepHz: 60,
    maxStepsPerFrame: 12,
  },
  match: {
    defaultBallCount: 16,
    minBalls: 4,
    maxBalls: 24,
    introDuration: 3.6,
    suddenDeathAt: 108,
    /** Once this many balls or fewer are left, sudden death starts within `endgameSuddenDeathDelay`. */
    endgameBalls: 4,
    endgameSuddenDeathDelay: 25,
    timeLimit: 170,
    autoRestartDelay: 10,
    killCreditWindow: 5,
    spawnRadius: 8.5,
  },
  arena: {
    rings: [
      { inner: 0, outer: 4.6, segments: 1 },
      { inner: 4.6, outer: 8, segments: 10 },
      { inner: 8, outer: 11.5, segments: 14 },
      { inner: 11.5, outer: 15, segments: 18 },
    ] as RingDef[],
    thickness: 1.2,
    /** Fraction of a ball's radius that may hang over the edge before it falls. */
    fallLeniency: 0.3,
    fallDuration: 1.35,
    bumpers: {
      ring: 1,
      count: 3,
      distance: 6.3,
      radius: 0.6,
      power: 11.5,
      stun: 0.25,
    },
  },
  zone: {
    warnDuration: 5,
    collapseSpread: 1.6,
    /** With this many balls or fewer left, the next ring collapse is pulled forward. */
    fewLeft: 4,
    /** Seconds (after the warning) before a pulled-forward collapse begins. */
    fewLeftCollapseDelay: 6,
    schedule: [
      { ring: 3, at: 32 },
      { ring: 2, at: 62 },
      { ring: 1, at: 94 },
    ] as CollapseStep[],
  },
  physics: {
    gravity: 24,
    drag: 2,
    restitution: 0.3,
    /** Fraction of acceleration available while moving faster than max speed. */
    overspeedControl: 0.4,
    airControl: 0.65,
    turnRate: 11,
    hopSpeed: 3.4,
    hopInterval: [0.36, 0.58] as [number, number],
    maxSpeed: 32,
  },
  combat: {
    minStrikeSpeed: 3,
    /** Subtracted from approach speed before damage, so light bumps barely hurt. */
    strikeSpeedOffset: 1.5,
    damagePerSpeed: 0.58,
    speedExponent: 1.18,
    referenceMass: 1,
    massDamageExponent: 0.3,
    dashDamageMult: 1.55,
    dashKnockMult: 1.3,
    knockbackPerSpeed: 0.18,
    /** Knockback multiplier at FIGHT; ramps to 1 over `openingKnockbackRamp` seconds. */
    openingKnockbackMult: 0.5,
    openingKnockbackRamp: 25,
    spikesMult: 1.6,
    rageMult: 1.25,
    backstabMult: 1.35,
    backstabDot: 0.7,
    braceDamageMult: 0.3,
    braceFrontDot: 0.5,
    braceMassMult: 3,
    braceRecoilPerSpeed: 0.75,
    braceRecoilStun: 0.55,
    stunThreshold: 10,
    stunPerDamage: 0.012,
    maxStun: 0.45,
    popPerSpeed: 0.35,
    maxPop: 6,
    pairCooldown: 0.22,
    killHealRatio: 0.2,
    growthRadiusPerKill: 0.045,
    growthMassPerKill: 0.09,
    maxGrowthStacks: 5,
    grudgeDecayPerSecond: 0.04,
  },
  abilities: {
    staminaMax: 100,
    staminaRegen: 17,
    dash: {
      windup: 0.38,
      duration: 0.32,
      speed: 12.5,
      /** Dash speed scales with (referenceMass / baseMass)^massExponent; light balls dash faster. */
      massExponent: 0.6,
      cost: 34,
      cooldown: 2.6,
      exitSpeedMult: 0.45,
    },
    brace: { duration: 1.0, cost: 28, cooldown: 2.4, speedMult: 0.2 },
    dodge: { duration: 0.18, impulse: 9.5, cost: 20, cooldown: 1.7 },
    windupSpeedMult: 0.3,
  },
  pickups: {
    openingBurst: 3,
    firstSpawnDelay: 6,
    interval: [5, 8] as [number, number],
    maxActive: 4,
    life: 16,
    radius: 0.45,
    heal: { ratio: 0.3 },
    shield: { amount: 40, duration: 8 },
    spikes: { hits: 3 },
    heavy: { duration: 8, massMult: 1.8, radiusMult: 1.25 },
    haste: { duration: 7, speedMult: 1.35, cooldownMult: 0.5 },
  },
  suddenDeath: {
    decayPerSecond: 3,
    decayRampPer10s: 1.5,
    rageCooldownMult: 0.6,
  },
  ai: {
    thinkInterval: [0.42, 0.16] as [number, number],
    reactionTime: [0.42, 0.1] as [number, number],
    sightRange: 18,
    hysteresis: 0.18,
    dashRange: [3, 6.5] as [number, number],
    evadeDuration: 0.55,
    edgeComfort: 4,
    leadTime: [0.18, 0.5] as [number, number],
    stalkDistance: 5.5,
    /** Seconds after FIGHT over which aggression ramps from `warmupFloor` to full. */
    warmupDuration: 18,
    warmupFloor: 0.35,
  },
};

export type Config = typeof GameConfig;

function assertPositive(path: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new InvalidConfigValueError(path, value, "must be a positive number");
  }
}

/** Validates structural invariants; throws InvalidConfigValueError on failure. */
export function validateConfig(config: Config): Config {
  const { rings } = config.arena;
  if (rings.length < 2) {
    throw new InvalidConfigValueError(
      "arena.rings",
      rings.length,
      "needs at least 2 rings",
    );
  }
  rings.forEach((ring, i) => {
    const prevOuter = i === 0 ? 0 : rings[i - 1].outer;
    if (ring.inner !== prevOuter) {
      throw new InvalidConfigValueError(
        `arena.rings[${i}].inner`,
        ring.inner,
        "rings must be contiguous",
      );
    }
    if (ring.outer <= ring.inner) {
      throw new InvalidConfigValueError(
        `arena.rings[${i}].outer`,
        ring.outer,
        "outer must exceed inner",
      );
    }
    if (!Number.isInteger(ring.segments) || ring.segments < 1) {
      throw new InvalidConfigValueError(
        `arena.rings[${i}].segments`,
        ring.segments,
        "must be a positive integer",
      );
    }
  });

  config.zone.schedule.forEach((step, i) => {
    if (step.ring <= 0 || step.ring >= rings.length) {
      throw new InvalidConfigValueError(
        `zone.schedule[${i}].ring`,
        step.ring,
        "must reference a collapsible ring",
      );
    }
    if (step.at <= config.zone.warnDuration) {
      throw new InvalidConfigValueError(
        `zone.schedule[${i}].at`,
        step.at,
        "must be later than the warning duration",
      );
    }
  });

  const { minBalls, maxBalls, defaultBallCount } = config.match;
  if (
    minBalls < 2 ||
    maxBalls < minBalls ||
    defaultBallCount < minBalls ||
    defaultBallCount > maxBalls
  ) {
    throw new InvalidConfigValueError(
      "match",
      { minBalls, maxBalls, defaultBallCount },
      "inconsistent ball counts",
    );
  }

  assertPositive("sim.stepHz", config.sim.stepHz);
  assertPositive("physics.gravity", config.physics.gravity);
  assertPositive("combat.damagePerSpeed", config.combat.damagePerSpeed);
  assertPositive("abilities.staminaMax", config.abilities.staminaMax);
  assertPositive("arena.fallDuration", config.arena.fallDuration);
  return config;
}
