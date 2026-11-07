import { describe, expect, it } from "vitest";
import { GameConfig } from "../config/GameConfig";
import { resolveStrike, type Striker } from "../systems/combat/DamageModel";

const combat = GameConfig.combat;
/** Normal from attacker (at origin) to defender (on +x). */
const normal = { x: 1, z: 0 };

const striker = (overrides: Partial<Striker> = {}): Striker => ({
  approachSpeed: 10,
  mass: 1,
  facing: 0,
  dashing: false,
  spikes: false,
  bracing: false,
  rage: false,
  ...overrides,
});

/** Defender facing back toward the attacker (-x). */
const facingAttacker = Math.PI;

describe("resolveStrike", () => {
  it("ignores grazes below the minimum strike speed", () => {
    const r = resolveStrike(
      striker({ approachSpeed: combat.minStrikeSpeed - 0.1 }),
      striker({ facing: facingAttacker }),
      normal,
      combat,
    );
    expect(r.damage).toBe(0);
    expect(r.knockback).toBe(0);
  });

  it("deals more damage at higher speed", () => {
    const slow = resolveStrike(
      striker({ approachSpeed: 6 }),
      striker({ facing: facingAttacker }),
      normal,
      combat,
    );
    const fast = resolveStrike(
      striker({ approachSpeed: 12 }),
      striker({ facing: facingAttacker }),
      normal,
      combat,
    );
    expect(fast.damage).toBeGreaterThan(slow.damage * 2);
  });

  it("amplifies dashes and tags them", () => {
    const plain = resolveStrike(
      striker(),
      striker({ facing: facingAttacker }),
      normal,
      combat,
    );
    const dash = resolveStrike(
      striker({ dashing: true }),
      striker({ facing: facingAttacker }),
      normal,
      combat,
    );
    expect(dash.damage).toBeCloseTo(plain.damage * combat.dashDamageMult);
    expect(dash.knockback).toBeGreaterThan(plain.knockback);
    expect(dash.tags).toContain("dash");
  });

  it("rewards hitting from behind", () => {
    const front = resolveStrike(
      striker(),
      striker({ facing: facingAttacker }),
      normal,
      combat,
    );
    const back = resolveStrike(
      striker(),
      striker({ facing: 0 }),
      normal,
      combat,
    );
    expect(back.tags).toContain("backstab");
    expect(back.damage).toBeCloseTo(front.damage * combat.backstabMult);
  });

  it("lets a frontal brace block and recoil the attacker", () => {
    const open = resolveStrike(
      striker(),
      striker({ facing: facingAttacker }),
      normal,
      combat,
    );
    const braced = resolveStrike(
      striker(),
      striker({ facing: facingAttacker, bracing: true }),
      normal,
      combat,
    );
    expect(braced.tags).toContain("blocked");
    expect(braced.damage).toBeLessThan(open.damage * 0.5);
    expect(braced.recoil).toBeGreaterThan(0);
    expect(braced.attackerStun).toBeGreaterThan(0);
  });

  it("does not let a brace block hits from behind", () => {
    const r = resolveStrike(
      striker(),
      striker({ facing: 0, bracing: true }),
      normal,
      combat,
    );
    expect(r.tags).not.toContain("blocked");
    expect(r.tags).toContain("backstab");
  });

  it("knocks light balls further than heavy ones", () => {
    const light = resolveStrike(
      striker(),
      striker({ facing: facingAttacker, mass: 0.7 }),
      normal,
      combat,
    );
    const heavy = resolveStrike(
      striker(),
      striker({ facing: facingAttacker, mass: 2 }),
      normal,
      combat,
    );
    expect(light.knockback).toBeGreaterThan(heavy.knockback);
  });
});
