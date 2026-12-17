import { GameConfig, type Config } from "./GameConfig";

export type ModeId = "classic" | "blitz" | "chaos" | "teams";

export interface ModeDef {
  id: ModeId;
  label: string;
  icon: string;
  blurb: string;
  /** Number of teams; 0 means every ball for itself. */
  teams: number;
  /** Changes this mode makes to a copy of the base config. */
  tune?: (config: Config) => void;
}

export const TEAM_NAMES = ["Red", "Blue"] as const;
/** Base hues per team, fed to hslToRgb. */
export const TEAM_HUES = [0.995, 0.6] as const;

export const MODES: Record<ModeId, ModeDef> = {
  classic: {
    id: "classic",
    label: "Classic",
    icon: "⚪",
    blurb: "Every ball for itself.",
    teams: 0,
  },
  blitz: {
    id: "blitz",
    label: "Blitz",
    icon: "⚡",
    blurb: "The arena falls twice as fast. Every round ends inside 95 seconds.",
    teams: 0,
    tune: (c) => {
      c.match.introDuration = 2.6;
      c.match.suddenDeathAt = 58;
      c.match.endgameSuddenDeathDelay = 12;
      c.match.timeLimit = 95;
      c.zone.warnDuration = 4;
      c.zone.fewLeftCollapseDelay = 3;
      c.zone.schedule = [
        { ring: 3, at: 15 },
        { ring: 2, at: 30 },
        { ring: 1, at: 46 },
      ];
      c.combat.openingKnockbackRamp = 8;
      c.ai.warmupDuration = 5;
      c.pickups.firstSpawnDelay = 3;
    },
  },
  chaos: {
    id: "chaos",
    label: "Chaos",
    icon: "🌀",
    blurb: "Pickups rain down, bumpers hit harder, every bump flies further.",
    teams: 0,
    tune: (c) => {
      c.pickups.openingBurst = 8;
      c.pickups.firstSpawnDelay = 1;
      c.pickups.interval = [1.2, 2.2];
      c.pickups.maxActive = 9;
      c.pickups.life = 12;
      c.arena.bumpers.count = 5;
      c.arena.bumpers.power = 15;
      c.combat.knockbackPerSpeed = 0.24;
      c.combat.openingKnockbackMult = 0.8;
      c.abilities.staminaRegen = 26;
    },
  },
  teams: {
    id: "teams",
    label: "Teams",
    icon: "🤝",
    blurb: "Red against Blue. No friendly fire. Last team rolling wins.",
    teams: 2,
  },
};

export const MODE_IDS = Object.keys(MODES) as ModeId[];
export const DEFAULT_MODE: ModeId = "classic";

/** A fresh config for a mode; never mutates the base. */
export function configForMode(mode: ModeId, base: Config = GameConfig): Config {
  const config = structuredClone(base);
  MODES[mode].tune?.(config);
  return config;
}

/** Reads a mode id from user text (e.g. `?mode=`), or null if unknown. */
export function parseMode(raw: string | null | undefined): ModeId | null {
  const id = raw?.trim().toLowerCase();
  return id && Object.hasOwn(MODES, id) ? (id as ModeId) : null;
}
