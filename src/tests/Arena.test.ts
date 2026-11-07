import { describe, expect, it } from "vitest";
import { GameConfig } from "../config/GameConfig";
import { Random } from "../core/Random";
import { len } from "../core/Vec2";
import { ArenaState } from "../resources/ArenaState";

const rings = GameConfig.arena.rings;
const outer = rings[rings.length - 1];

describe("ArenaState", () => {
  it("maps distances to rings", () => {
    const arena = new ArenaState(rings);
    expect(arena.ringIndexAt(0)).toBe(0);
    expect(arena.ringIndexAt((outer.inner + outer.outer) / 2)).toBe(
      rings.length - 1,
    );
    expect(arena.ringIndexAt(outer.outer + 1)).toBe(-1);
    expect(arena.maxRadius).toBe(outer.outer);
  });

  it("reports holes where segments have collapsed", () => {
    const arena = new ArenaState(rings);
    const r = (outer.inner + outer.outer) / 2;
    const pos = { x: r, z: 0.01 };
    expect(arena.isSolidAt(pos)).toBe(true);
    const ring = arena.rings[rings.length - 1];
    ring.segments[arena.segmentIndexAt(ring, pos)].solid = false;
    expect(arena.isSolidAt(pos)).toBe(false);
    expect(arena.isSolidAt({ x: -r, z: 0.01 })).toBe(true);
  });

  it("shrinks the safe radius when a ring is warned", () => {
    const arena = new ArenaState(rings);
    expect(arena.safeRadius()).toBe(outer.outer);
    arena.rings[rings.length - 1].warned = true;
    expect(arena.safeRadius()).toBe(outer.inner);
    expect(arena.solidRadius()).toBe(outer.outer);
    arena.rings[rings.length - 1].segments.forEach((s) => (s.solid = false));
    expect(arena.solidRadius()).toBe(outer.inner);
  });

  it("picks safe points inside the safe radius", () => {
    const arena = new ArenaState(rings);
    arena.rings[rings.length - 1].warned = true;
    const rng = new Random(3);
    for (let i = 0; i < 200; i++) {
      expect(len(arena.randomSafePoint(rng, 1))).toBeLessThanOrEqual(
        arena.safeRadius() - 1 + 1e-9,
      );
    }
  });
});
