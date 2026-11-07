import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { World } from "../core/World";
import {
  EntityNotFoundError,
  FatalError,
  InvalidArgumentError,
} from "../errors/GameErrors";
import {
  attempt,
  bound,
  finiteArgs,
  guarded,
  requireEntity,
} from "../utils/Decorators";
import { ErrorReporter } from "../utils/ErrorReporter";

class Subject {
  readonly world = new World<{ hp: number }>();
  value = 3;

  @guarded({ fallback: -1 })
  risky(fail: boolean): number {
    if (fail) throw new Error("nope");
    return 1;
  }

  @guarded()
  fatal(): void {
    throw new FatalError("stop everything");
  }

  @finiteArgs
  scale(n: number): number {
    return n * 2;
  }

  @requireEntity()
  touch(entity: number): number {
    return entity;
  }

  @bound
  read(): number {
    return this.value;
  }
}

describe("decorators", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("guarded returns the fallback and reports recoverable errors", () => {
    const s = new Subject();
    const before = ErrorReporter.totalReports();
    expect(s.risky(false)).toBe(1);
    expect(s.risky(true)).toBe(-1);
    expect(ErrorReporter.totalReports()).toBe(before + 1);
  });

  it("guarded never swallows fatal errors", () => {
    expect(() => new Subject().fatal()).toThrow(FatalError);
  });

  it("finiteArgs rejects NaN and Infinity", () => {
    const s = new Subject();
    expect(s.scale(2)).toBe(4);
    expect(() => s.scale(Number.NaN)).toThrow(InvalidArgumentError);
    expect(() => s.scale(Infinity)).toThrow(InvalidArgumentError);
  });

  it("requireEntity validates against this.world", () => {
    const s = new Subject();
    const e = s.world.create();
    expect(s.touch(e)).toBe(e);
    expect(() => s.touch(999)).toThrow(EntityNotFoundError);
  });

  it("bound keeps `this` when detached", () => {
    const s = new Subject();
    const read = s.read;
    expect(read()).toBe(3);
  });

  it("attempt returns the fallback on failure", () => {
    expect(attempt("test", () => 5, 0)).toBe(5);
    expect(
      attempt(
        "test",
        () => {
          throw new Error("x");
        },
        0,
      ),
    ).toBe(0);
  });
});
