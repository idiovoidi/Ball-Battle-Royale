/**
 * Exception hierarchy for the whole game.
 *
 * GameError
 * ├── ConfigError
 * │   └── InvalidConfigValueError
 * ├── InvalidArgumentError
 * ├── EcsError
 * │   ├── EntityNotFoundError
 * │   └── ComponentMissingError
 * ├── SimulationError
 * │   ├── PhysicsError
 * │   └── AiError
 * ├── RenderError
 * │   └── AssetError
 * ├── UiError
 * └── FatalError (never swallowed by `guarded`)
 */

export type ErrorContext = Record<string, unknown>;

export class GameError extends Error {
  readonly context: ErrorContext;
  readonly recoverable: boolean = true;

  constructor(message: string, context: ErrorContext = {}) {
    super(message);
    this.name = new.target.name;
    this.context = context;
  }
}

export class ConfigError extends GameError {}

export class InvalidConfigValueError extends ConfigError {
  constructor(path: string, value: unknown, reason: string) {
    super(`Invalid config value at "${path}": ${reason}`, { path, value });
  }
}

export class InvalidArgumentError extends GameError {}

export class EcsError extends GameError {}

export class EntityNotFoundError extends EcsError {
  constructor(entity: number, where?: string) {
    super(`Entity ${entity} does not exist${where ? ` (${where})` : ""}`, {
      entity,
    });
  }
}

export class ComponentMissingError extends EcsError {
  constructor(entity: number, component: string) {
    super(`Entity ${entity} is missing component "${component}"`, {
      entity,
      component,
    });
  }
}

export class SimulationError extends GameError {}

export class PhysicsError extends SimulationError {}

export class AiError extends SimulationError {}

export class RenderError extends GameError {}

export class AssetError extends RenderError {}

export class UiError extends GameError {}

export class FatalError extends GameError {
  override readonly recoverable: boolean = false;
}
