export type ArchetypeId =
  | "brawler"
  | "tactician"
  | "survivor"
  | "scavenger"
  | "bully"
  | "avenger"
  | "juggernaut"
  | "wildcard";

/** Personality traits, each in [0, 1]. They drive every AI decision. */
export interface Traits {
  /** Desire to start fights. */
  aggression: number;
  /** Fear of edges, stronger enemies and low health. */
  caution: number;
  /** Flanking, ring-out setups, aim leading. */
  cunning: number;
  /** Interest in pickups. */
  greed: number;
  /** Holding grudges against whoever hurt them. */
  vengeance: number;
  /** Preference for weak, distracted or already-hurt targets. */
  predation: number;
  /** Reaction speed and chance to notice incoming dashes. */
  reflex: number;
  /** Willingness to wait, stalk and brace instead of acting rashly. */
  patience: number;
  /** Erratic decision noise. */
  chaos: number;
}

export const TRAIT_KEYS: readonly (keyof Traits)[] = [
  "aggression",
  "caution",
  "cunning",
  "greed",
  "vengeance",
  "predation",
  "reflex",
  "patience",
  "chaos",
];

export interface BodyDef {
  radius: number;
  density: number;
  maxHp: number;
  maxSpeed: number;
  accel: number;
}

export interface ArchetypeDef {
  id: ArchetypeId;
  label: string;
  icon: string;
  blurb: string;
  traits: Traits;
  body: BodyDef;
}

export const ARCHETYPES: Record<ArchetypeId, ArchetypeDef> = {
  brawler: {
    id: "brawler",
    label: "Brawler",
    icon: "🥊",
    blurb: "Charges first, thinks never.",
    traits: {
      aggression: 0.92,
      caution: 0.18,
      cunning: 0.3,
      greed: 0.3,
      vengeance: 0.6,
      predation: 0.35,
      reflex: 0.5,
      patience: 0.15,
      chaos: 0.3,
    },
    body: { radius: 0.74, density: 1.05, maxHp: 142, maxSpeed: 6.6, accel: 20 },
  },
  tactician: {
    id: "tactician",
    label: "Tactician",
    icon: "🧠",
    blurb: "Flanks, baits dashes and lines up ring-outs.",
    traits: {
      aggression: 0.55,
      caution: 0.55,
      cunning: 0.95,
      greed: 0.4,
      vengeance: 0.3,
      predation: 0.6,
      reflex: 0.75,
      patience: 0.7,
      chaos: 0.08,
    },
    body: { radius: 0.66, density: 1, maxHp: 150, maxSpeed: 7.4, accel: 23 },
  },
  survivor: {
    id: "survivor",
    label: "Survivor",
    icon: "🛡️",
    blurb: "Lets others fight, then picks off the winner.",
    traits: {
      aggression: 0.3,
      caution: 0.8,
      cunning: 0.6,
      greed: 0.55,
      vengeance: 0.2,
      predation: 0.75,
      reflex: 0.85,
      patience: 0.85,
      chaos: 0.12,
    },
    body: { radius: 0.6, density: 0.95, maxHp: 100, maxSpeed: 7.2, accel: 24 },
  },
  scavenger: {
    id: "scavenger",
    label: "Scavenger",
    icon: "💎",
    blurb: "Hoards every power-up on the field.",
    traits: {
      aggression: 0.4,
      caution: 0.5,
      cunning: 0.5,
      greed: 0.95,
      vengeance: 0.35,
      predation: 0.5,
      reflex: 0.65,
      patience: 0.4,
      chaos: 0.2,
    },
    body: { radius: 0.62, density: 1.08, maxHp: 128, maxSpeed: 7.7, accel: 23 },
  },
  bully: {
    id: "bully",
    label: "Bully",
    icon: "😈",
    blurb: "Hunts whoever is weakest.",
    traits: {
      aggression: 0.75,
      caution: 0.4,
      cunning: 0.5,
      greed: 0.35,
      vengeance: 0.4,
      predation: 0.95,
      reflex: 0.55,
      patience: 0.35,
      chaos: 0.15,
    },
    body: { radius: 0.72, density: 1.18, maxHp: 160, maxSpeed: 6.9, accel: 21 },
  },
  avenger: {
    id: "avenger",
    label: "Avenger",
    icon: "🔥",
    blurb: "Never forgets who hit them.",
    traits: {
      aggression: 0.6,
      caution: 0.35,
      cunning: 0.45,
      greed: 0.3,
      vengeance: 1,
      predation: 0.3,
      reflex: 0.65,
      patience: 0.3,
      chaos: 0.2,
    },
    body: { radius: 0.68, density: 1, maxHp: 140, maxSpeed: 7, accel: 21 },
  },
  juggernaut: {
    id: "juggernaut",
    label: "Juggernaut",
    icon: "🪨",
    blurb: "Slow, heavy, braces through everything.",
    traits: {
      aggression: 0.6,
      caution: 0.3,
      cunning: 0.2,
      greed: 0.25,
      vengeance: 0.5,
      predation: 0.3,
      reflex: 0.45,
      patience: 0.75,
      chaos: 0.1,
    },
    body: { radius: 0.84, density: 0.8, maxHp: 145, maxSpeed: 5.6, accel: 16 },
  },
  wildcard: {
    id: "wildcard",
    label: "Wildcard",
    icon: "🎲",
    blurb: "Nobody knows. Not even them.",
    traits: {
      aggression: 0.5,
      caution: 0.5,
      cunning: 0.5,
      greed: 0.5,
      vengeance: 0.5,
      predation: 0.5,
      reflex: 0.5,
      patience: 0.5,
      chaos: 0.9,
    },
    body: { radius: 0.68, density: 1, maxHp: 132, maxSpeed: 7, accel: 21 },
  },
};

export const ARCHETYPE_IDS = Object.keys(ARCHETYPES) as ArchetypeId[];

/** Reference radius at which density == mass. */
export const REFERENCE_RADIUS = 0.68;
