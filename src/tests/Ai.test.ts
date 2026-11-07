import { describe, expect, it } from "vitest";
import { ARCHETYPES, type Traits } from "../config/Archetypes";
import type {
  Perception,
  SeenBall,
  SeenPickup,
} from "../systems/ai/Perception";
import {
  chooseEvadeMode,
  pickupValue,
  scorePickup,
  scoreTarget,
} from "../systems/ai/UtilityScoring";

const traits = (overrides: Partial<Traits> = {}): Traits => ({
  ...ARCHETYPES.tactician.traits,
  ...overrides,
});

const perception = (
  overrides: Partial<Perception["self"]> = {},
): Perception => ({
  self: {
    e: 1,
    pos: { x: 0, z: 0 },
    hp: 120,
    hpRatio: 1,
    mass: 1,
    radius: 0.68,
    edgeDist: 8,
    onWarnedRing: false,
    staminaRatio: 1,
    shielded: false,
    ...overrides,
  },
  safeRadius: 15,
  balls: [],
  pickups: [],
});

const seen = (overrides: Partial<SeenBall> = {}): SeenBall => ({
  e: 2,
  pos: { x: 4, z: 0 },
  vel: { x: 0, z: 0 },
  dist: 4,
  dir: { x: 1, z: 0 },
  hp: 120,
  hpRatio: 1,
  mass: 1,
  radius: 0.68,
  facing: 0,
  edgeDist: 8,
  bracing: false,
  stunned: false,
  engaged: false,
  isLeader: false,
  grudge: 0,
  ...overrides,
});

const pickup = (overrides: Partial<SeenPickup> = {}): SeenPickup => ({
  e: 3,
  kind: "heal",
  pos: { x: 2, z: 0 },
  dist: 2,
  edgeDist: 8,
  warned: false,
  ...overrides,
});

describe("target scoring", () => {
  it("makes predators prefer hurt targets", () => {
    const predator = traits({ predation: 1 });
    const p = perception();
    expect(
      scoreTarget(p, seen({ hp: 30, hpRatio: 0.25 }), predator),
    ).toBeGreaterThan(scoreTarget(p, seen(), predator));
  });

  it("makes cunning balls prefer targets near the edge", () => {
    const schemer = traits({ cunning: 1 });
    const p = perception();
    expect(scoreTarget(p, seen({ edgeDist: 0.5 }), schemer)).toBeGreaterThan(
      scoreTarget(p, seen(), schemer),
    );
  });

  it("discourages charging into a brace", () => {
    const p = perception();
    expect(scoreTarget(p, seen({ bracing: true }), traits())).toBeLessThan(
      scoreTarget(p, seen(), traits()),
    );
  });

  it("weights grudges by vengeance", () => {
    const p = perception();
    const t = seen({ grudge: 40 });
    expect(scoreTarget(p, t, traits({ vengeance: 1 }))).toBeGreaterThan(
      scoreTarget(p, t, traits({ vengeance: 0 })),
    );
  });
});

describe("pickup scoring", () => {
  it("values heals by missing health", () => {
    expect(
      pickupValue("heal", perception({ hpRatio: 0.3 }), traits()),
    ).toBeGreaterThan(pickupValue("heal", perception(), traits()));
  });

  it("never goes for pickups on a warned ring", () => {
    expect(scorePickup(perception(), pickup({ warned: true }), traits())).toBe(
      -Infinity,
    );
  });

  it("scales with greed", () => {
    const p = perception({ hpRatio: 0.5 });
    expect(scorePickup(p, pickup(), traits({ greed: 1 }))).toBeGreaterThan(
      scorePickup(p, pickup(), traits({ greed: 0.1 })),
    );
  });
});

describe("evade mode", () => {
  const threat = seen({ dist: 2 });

  it("braces when patient and cornered", () => {
    const mode = chooseEvadeMode({
      perception: perception({ edgeDist: 1 }),
      traits: traits({ patience: 1, reflex: 0.1, cunning: 0.1 }),
      threat,
      abilities: { canBrace: true, canDodge: true },
    });
    expect(mode).toBe("brace");
  });

  it("dodges when reflexive with room to move", () => {
    const mode = chooseEvadeMode({
      perception: perception(),
      traits: traits({ patience: 0, reflex: 1, cunning: 1 }),
      threat: seen({ dist: 5 }),
      abilities: { canBrace: true, canDodge: true },
    });
    expect(mode).toBe("dodge");
  });

  it("sidesteps when both abilities are on cooldown", () => {
    const mode = chooseEvadeMode({
      perception: perception(),
      traits: traits(),
      threat,
      abilities: { canBrace: false, canDodge: false },
    });
    expect(mode).toBe("sidestep");
  });
});
