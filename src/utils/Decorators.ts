/**
 * Universal error-checking decorators (TC39 standard decorators).
 *
 * Usage:
 *   class FooSystem {
 *     @guarded()                update(dt: number) { ... }
 *     @finiteArgs @guarded()    move(x: number) { ... }
 *     @requireEntity() @guarded() poke(e: Entity) { ... }
 *   }
 */
import {
  EntityNotFoundError,
  GameError,
  InvalidArgumentError,
} from "../errors/GameErrors";
import { ErrorReporter } from "./ErrorReporter";

type AnyMethod<This, Args extends unknown[], R> = (
  this: This,
  ...args: Args
) => R;

function labelOf(instance: unknown, member: string | symbol): string {
  const ctor = (instance as { constructor?: { name?: string } } | null)
    ?.constructor;
  return `${ctor?.name ?? "Anonymous"}.${String(member)}`;
}

export interface GuardOptions<R> {
  /** Value returned when the method throws a recoverable error. */
  fallback?: R;
}

/**
 * Catches recoverable errors, reports them (throttled) and returns a fallback
 * so a single faulty system cannot take down the frame loop. FatalErrors are
 * always rethrown.
 */
export function guarded<R = undefined>(options: GuardOptions<R> = {}) {
  return function <This, Args extends unknown[]>(
    target: AnyMethod<This, Args, R>,
    context: ClassMethodDecoratorContext<This, AnyMethod<This, Args, R>>,
  ): AnyMethod<This, Args, R> {
    return function (this: This, ...args: Args): R {
      try {
        return target.call(this, ...args);
      } catch (error) {
        if (error instanceof GameError && !error.recoverable) throw error;
        ErrorReporter.report(error, labelOf(this, context.name));
        return options.fallback as R;
      }
    };
  };
}

/** Throws InvalidArgumentError if any numeric argument is NaN or infinite. */
export function finiteArgs<This, Args extends unknown[], R>(
  target: AnyMethod<This, Args, R>,
  context: ClassMethodDecoratorContext<This, AnyMethod<This, Args, R>>,
): AnyMethod<This, Args, R> {
  return function (this: This, ...args: Args): R {
    args.forEach((arg, i) => {
      if (typeof arg === "number" && !Number.isFinite(arg)) {
        throw new InvalidArgumentError(
          `${labelOf(this, context.name)}: argument ${i} is not finite (${arg})`,
          { index: i, value: arg },
        );
      }
    });
    return target.call(this, ...args);
  };
}

interface HasWorld {
  readonly world: { isAlive(entity: number): boolean };
}

/**
 * Validates that the entity argument at `argIndex` is alive in `this.world`,
 * throwing EntityNotFoundError otherwise.
 */
export function requireEntity(argIndex = 0) {
  return function <This extends HasWorld, Args extends unknown[], R>(
    target: AnyMethod<This, Args, R>,
    context: ClassMethodDecoratorContext<This, AnyMethod<This, Args, R>>,
  ): AnyMethod<This, Args, R> {
    return function (this: This, ...args: Args): R {
      const entity = args[argIndex];
      if (typeof entity !== "number" || !this.world.isAlive(entity)) {
        throw new EntityNotFoundError(
          Number(entity),
          labelOf(this, context.name),
        );
      }
      return target.call(this, ...args);
    };
  };
}

/** Warns (throttled) when a method exceeds its time budget in milliseconds. */
export function budget(ms: number) {
  return function <This, Args extends unknown[], R>(
    target: AnyMethod<This, Args, R>,
    context: ClassMethodDecoratorContext<This, AnyMethod<This, Args, R>>,
  ): AnyMethod<This, Args, R> {
    let lastWarn = 0;
    return function (this: This, ...args: Args): R {
      const start = performance.now();
      const result = target.call(this, ...args);
      const elapsed = performance.now() - start;
      if (elapsed > ms && start - lastWarn > 5000) {
        lastWarn = start;
        console.warn(
          `[budget] ${labelOf(this, context.name)} took ${elapsed.toFixed(1)}ms (budget ${ms}ms)`,
        );
      }
      return result;
    };
  };
}

/** Binds the method to its instance so it can be passed as a callback. */
export function bound<This, Args extends unknown[], R>(
  target: AnyMethod<This, Args, R>,
  context: ClassMethodDecoratorContext<This, AnyMethod<This, Args, R>>,
): void {
  context.addInitializer(function (this: This) {
    const self = this as Record<string | symbol, unknown>;
    self[context.name] = target.bind(this);
  });
}

/** Functional counterpart of `guarded` for callbacks and listeners. */
export function attempt<R>(where: string, fn: () => R, fallback: R): R;
export function attempt<R>(where: string, fn: () => R): R | undefined;
export function attempt<R>(
  where: string,
  fn: () => R,
  fallback?: R,
): R | undefined {
  try {
    return fn();
  } catch (error) {
    if (error instanceof GameError && !error.recoverable) throw error;
    ErrorReporter.report(error, where);
    return fallback;
  }
}
