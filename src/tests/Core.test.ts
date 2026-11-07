import { describe, expect, it, vi } from "vitest";
import { EventBus } from "../core/EventBus";
import { Random } from "../core/Random";
import { World } from "../core/World";
import {
  ComponentMissingError,
  EntityNotFoundError,
} from "../errors/GameErrors";
import { ErrorReporter } from "../utils/ErrorReporter";

interface TestComponents {
  pos: { x: number };
  tag: true;
}

describe("World", () => {
  it("queries entities by component set", () => {
    const world = new World<TestComponents>();
    const a = world.create();
    const b = world.create();
    world.add(a, "pos", { x: 1 });
    world.add(b, "pos", { x: 2 });
    world.add(b, "tag", true);
    expect(world.query("pos")).toEqual([a, b]);
    expect(world.query("pos", "tag")).toEqual([b]);
  });

  it("defers destruction until flush", () => {
    const world = new World<TestComponents>();
    const a = world.create();
    world.add(a, "pos", { x: 1 });
    world.destroy(a);
    expect(world.isAlive(a)).toBe(false);
    expect(world.query("pos")).toEqual([]);
    expect(world.get(a, "pos")).toBeDefined();
    world.flush();
    expect(world.get(a, "pos")).toBeUndefined();
    expect(world.size).toBe(0);
  });

  it("throws typed errors for missing entities and components", () => {
    const world = new World<TestComponents>();
    const a = world.create();
    expect(() => world.require(a, "pos")).toThrow(ComponentMissingError);
    world.destroy(a);
    world.flush();
    expect(() => world.add(a, "tag", true)).toThrow(EntityNotFoundError);
  });
});

describe("Random", () => {
  it("is deterministic per seed", () => {
    const a = new Random(42);
    const b = new Random(42);
    const seqA = Array.from({ length: 10 }, () => a.next());
    const seqB = Array.from({ length: 10 }, () => b.next());
    expect(seqA).toEqual(seqB);
    expect(new Random(43).next()).not.toBe(seqA[0]);
  });

  it("keeps values in range", () => {
    const rng = new Random(7);
    for (let i = 0; i < 1000; i++) {
      const v = rng.range(-2, 3);
      expect(v).toBeGreaterThanOrEqual(-2);
      expect(v).toBeLessThan(3);
    }
  });
});

describe("EventBus", () => {
  it("isolates a throwing listener from the others", () => {
    const warn = vi.spyOn(console, "error").mockImplementation(() => {});
    const bus = new EventBus<{ ping: { n: number } }>();
    const received: number[] = [];
    bus.on("ping", () => {
      throw new Error("boom");
    });
    bus.on("ping", ({ n }) => received.push(n));
    const before = ErrorReporter.totalReports();
    bus.emit("ping", { n: 5 });
    expect(received).toEqual([5]);
    expect(ErrorReporter.totalReports()).toBe(before + 1);
    warn.mockRestore();
  });

  it("unsubscribes", () => {
    const bus = new EventBus<{ ping: { n: number } }>();
    const fn = vi.fn();
    const off = bus.on("ping", fn);
    off();
    bus.emit("ping", { n: 1 });
    expect(fn).not.toHaveBeenCalled();
  });
});
