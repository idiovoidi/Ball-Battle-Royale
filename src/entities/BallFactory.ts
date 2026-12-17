import type { Rgb } from "../components";
import {
  ARCHETYPES,
  ARCHETYPE_IDS,
  REFERENCE_RADIUS,
  TRAIT_KEYS,
  type ArchetypeDef,
  type ArchetypeId,
  type Traits,
} from "../config/Archetypes";
import { TEAM_HUES } from "../config/Modes";
import { BALL_NAMES } from "../config/Names";
import type { Random } from "../core/Random";
import { clamp01, type Vec2 } from "../core/Vec2";
import type { Entity } from "../core/World";
import type { SimContext } from "../resources/SimContext";

export function hslToRgb(h: number, s: number, l: number): Rgb {
  const k = (n: number) => (n + h * 12) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) =>
    l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return { r: f(0), g: f(8), b: f(4) };
}

export const rgbToCss = (c: Rgb): string =>
  `rgb(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)})`;

function freeColor(index: number, hueOffset: number): Rgb {
  return hslToRgb((hueOffset + index * 0.61803398875) % 1, 0.78, 0.56);
}

/** Team colours: one hue per team, with small shade steps so teammates stay tellable apart. */
export function teamColor(team: number, index: number): Rgb {
  const base = TEAM_HUES[team % TEAM_HUES.length];
  const step = (index * 0.37) % 1;
  return hslToRgb((base + (step - 0.5) * 0.06 + 1) % 1, 0.8, 0.44 + step * 0.2);
}

export function rollTraits(def: ArchetypeDef, rng: Random): Traits {
  const traits = { ...def.traits };
  for (const key of TRAIT_KEYS) {
    traits[key] =
      def.id === "wildcard" && key !== "chaos"
        ? rng.next()
        : clamp01(def.traits[key] + rng.gaussian() * 0.1);
  }
  return traits;
}

/** Balanced lineup: cycles through archetypes in a shuffled order. */
export function rollLineup(count: number, rng: Random): ArchetypeId[] {
  const lineup: ArchetypeId[] = [];
  while (lineup.length < count) {
    lineup.push(...rng.shuffle([...ARCHETYPE_IDS]));
  }
  return rng.shuffle(lineup.slice(0, count));
}

export interface BallSpawn {
  pos: Vec2;
  dropHeight: number;
  index: number;
  total: number;
  archetype: ArchetypeId;
  name: string;
  /** Team index in team modes; null in free-for-all. */
  team?: number | null;
}

export function pickNames(count: number, rng: Random): string[] {
  return rng.shuffle([...BALL_NAMES]).slice(0, count);
}

/** Assembles a ball entity from its components. */
export function createBall(
  ctx: SimContext,
  spawn: BallSpawn,
  hueOffset: number,
): Entity {
  const { world, rng, config } = ctx;
  const def = ARCHETYPES[spawn.archetype];
  const traits = rollTraits(def, rng);

  const sizeJitter =
    def.id === "wildcard" ? rng.range(0.82, 1.25) : rng.range(0.94, 1.06);
  const radius = def.body.radius * sizeJitter;
  const mass = def.body.density * (radius / REFERENCE_RADIUS) ** 2;
  const maxHp = Math.round(def.body.maxHp * rng.range(0.92, 1.08));

  const team = spawn.team ?? null;
  const color =
    team === null
      ? freeColor(spawn.index, hueOffset)
      : teamColor(team, spawn.index);

  const e = world.create();
  world.add(e, "identity", {
    name: spawn.name,
    color,
    css: rgbToCss(color),
    index: spawn.index,
    team,
  });
  world.add(e, "personality", { archetype: def.id, traits });
  world.add(e, "transform", {
    pos: { ...spawn.pos },
    y: spawn.dropHeight,
    vy: 0,
    facing: Math.atan2(-spawn.pos.z, -spawn.pos.x),
    grounded: false,
    hopTimer: rng.range(0.2, 0.6),
  });
  world.add(e, "body", {
    vel: { x: 0, z: 0 },
    radius,
    mass,
    baseRadius: radius,
    baseMass: mass,
    maxSpeed: def.body.maxSpeed * rng.range(0.95, 1.05),
    accel: def.body.accel,
  });
  world.add(e, "mover", { dir: { x: 0, z: 0 }, throttle: 0, face: null });
  world.add(e, "health", {
    hp: maxHp,
    max: maxHp,
    lastHitBy: null,
    lastHitAt: -Infinity,
  });
  world.add(e, "stamina", {
    value: config.abilities.staminaMax,
    max: config.abilities.staminaMax,
    regen: config.abilities.staminaRegen,
  });
  world.add(e, "abilities", {
    dash: {
      phase: "ready",
      t: 0,
      dir: { x: 1, z: 0 },
      cooldown: rng.range(0.5, 1.5),
    },
    brace: { active: false, t: 0, cooldown: 0 },
    dodge: { t: 0, cooldown: 0 },
  });
  world.add(e, "status", {
    stun: 0,
    shield: 0,
    shieldTime: 0,
    spikes: 0,
    heavy: 0,
    haste: 0,
    rage: false,
    growth: 0,
  });
  world.add(e, "brain", {
    tactic: "idle",
    target: null,
    pickup: null,
    evadeMode: "sidestep",
    threat: null,
    thinkIn: rng.range(0, 0.3),
    tacticTime: 0,
    grudges: new Map(),
    wanderAngle: rng.range(0, Math.PI * 2),
    orbitSide: rng.sign(),
    emotion: "focused",
    moodOverride: null,
    moodTimer: 0,
    intent: { icon: "…", text: "Getting ready" },
  });

  ctx.roster.add({
    entity: e,
    name: spawn.name,
    color,
    css: rgbToCss(color),
    archetype: def.id,
    team,
    traits,
    alive: true,
    hp: maxHp,
    maxHp,
    stamina: config.abilities.staminaMax,
    kills: 0,
    ringOutKills: 0,
    damageDealt: 0,
    damageTaken: 0,
    hits: 0,
    pickups: 0,
    placement: null,
    cause: null,
    killedBy: null,
    eliminatedAt: null,
    tactic: "idle",
    intent: { icon: "…", text: "Getting ready" },
    emotion: "focused",
    grudge: null,
  });

  return e;
}
