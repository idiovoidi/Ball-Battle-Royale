import { describe, expect, it } from "vitest";
import { framingFor, ResolutionGovernor } from "../render/Quality";

const halfWidth = (aspect: number) => {
  const { fov, distance } = framingFor(aspect);
  return Math.tan(fov / 2) * aspect * distance;
};

describe("framingFor", () => {
  it("leaves landscape screens as they were", () => {
    const wide = framingFor(16 / 9);
    expect(wide.fov).toBeCloseTo(0.78);
    expect(wide.distance).toBeCloseTo(1);
  });

  it("keeps the arena's width in view on tall phones", () => {
    const square = halfWidth(1);
    for (const aspect of [9 / 21, 9 / 16, 3 / 4])
      expect(halfWidth(aspect)).toBeGreaterThanOrEqual(square - 1e-6);
  });

  it("copes with a canvas that has no size yet", () => {
    expect(framingFor(NaN)).toEqual(framingFor(1));
    expect(framingFor(0)).toEqual(framingFor(1));
  });
});

describe("ResolutionGovernor", () => {
  const run = (g: ResolutionGovernor, fps: number, seconds: number) => {
    let changes = 0;
    for (let i = 0; i < fps * seconds; i++) if (g.sample(1 / fps)) changes++;
    return changes;
  };

  it("caps dense screens and holds when the game is smooth", () => {
    const g = new ResolutionGovernor(3);
    expect(g.ratio).toBe(1.5);
    expect(run(g, 60, 10)).toBe(0);
    expect(g.ratio).toBe(1.5);
  });

  it("steps down while frames stay slow, then stops at the floor", () => {
    const g = new ResolutionGovernor(3);
    expect(run(g, 20, 30)).toBe(3);
    expect(g.ratio).toBe(0.8);
  });

  it("skips steps that would change nothing and ignores hitches", () => {
    const g = new ResolutionGovernor(1);
    expect(g.sample(5)).toBe(false);
    expect(run(g, 20, 3)).toBe(1);
    expect(g.ratio).toBe(0.8);
  });
});
