import { describe, expect, it } from "vitest";
import { BusyMeter, duck, warningSlot } from "../audio/AudioMix";

describe("sound mix", () => {
  it("leaves a quiet scene at full volume", () => {
    expect(duck(0)).toBe(1);
    expect(duck(2)).toBe(1);
  });

  it("turns busy sounds down as a fight piles up, with a floor", () => {
    expect(duck(6)).toBeLessThan(duck(4));
    expect(duck(1000)).toBe(0.35);
  });

  it("busy meter rises with rapid hits and settles when it's quiet", () => {
    const meter = new BusyMeter(0.25);
    for (let i = 0; i < 10; i++) meter.hit(i * 0.02);
    expect(meter.read(0.2)).toBeGreaterThan(5);
    expect(meter.read(2)).toBeLessThan(0.1);
  });

  it("ticks every half second, then every quarter in the last second", () => {
    const slots = new Set<number>();
    for (let r = 3; r > 0; r -= 0.01) {
      const s = warningSlot(r, 3);
      if (s !== null) slots.add(s);
    }
    expect([...slots]).toEqual([12, 10, 8, 6, 4, 3, 2, 1]);
  });

  it("stays silent outside the warning window", () => {
    expect(warningSlot(3.5, 3)).toBeNull();
    expect(warningSlot(0, 3)).toBeNull();
    expect(warningSlot(-1, 3)).toBeNull();
  });
});
