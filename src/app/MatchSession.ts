import type { ComponentMap, GameWorld } from "../components";
import { validateConfig, type Config } from "../config/GameConfig";
import {
  DEFAULT_MODE,
  MODES,
  configForMode,
  type ModeId,
} from "../config/Modes";
import { EventBus } from "../core/EventBus";
import { Random } from "../core/Random";
import type { SimSystem } from "../core/System";
import { World } from "../core/World";
import { createBumpers } from "../entities/ArenaFactory";
import { createBall, pickNames, rollLineup } from "../entities/BallFactory";
import type { GameBus, GameEvents } from "../events/GameEvents";
import { ArenaState } from "../resources/ArenaState";
import { MatchState } from "../resources/MatchState";
import { Roster } from "../resources/Roster";
import type { SimContext } from "../resources/SimContext";
import { BrainSystem } from "../systems/ai/BrainSystem";
import { TacticSystem } from "../systems/ai/TacticSystem";
import { AbilityService } from "../systems/combat/AbilityService";
import { AbilitySystem } from "../systems/combat/AbilitySystem";
import { DamageService } from "../systems/combat/DamageService";
import { EliminationSystem } from "../systems/combat/EliminationSystem";
import { StatusSystem } from "../systems/combat/StatusSystem";
import { MatchSystem } from "../systems/match/MatchSystem";
import { StatsSystem } from "../systems/match/StatsSystem";
import { CollisionSystem } from "../systems/physics/CollisionSystem";
import { MovementSystem } from "../systems/physics/MovementSystem";
import { SupportSystem } from "../systems/physics/SupportSystem";
import { PickupSystem } from "../systems/world/PickupSystem";
import { ZoneSystem } from "../systems/world/ZoneSystem";

export interface MatchSettings {
  ballCount: number;
  seed: number;
  /** Game mode; defaults to classic. */
  mode?: ModeId;
  /** Overrides the mode's config entirely (tests, tuning). */
  config?: Config;
}

/**
 * Headless, deterministic simulation of a single match. Owns the ECS world
 * and the ordered list of systems; contains no rendering code.
 */
export class MatchSession implements SimContext {
  readonly world: GameWorld = new World<ComponentMap>();
  readonly bus: GameBus = new EventBus<GameEvents>();
  readonly rng: Random;
  readonly config: Config;
  readonly mode: ModeId;
  readonly arena: ArenaState;
  readonly match: MatchState;
  readonly roster = new Roster();
  readonly abilities: AbilityService;
  readonly damage: DamageService;

  private readonly systems: SimSystem[];
  private readonly disposables: { dispose(): void }[] = [];
  private accumulator = 0;
  private readonly step: number;

  constructor(settings: MatchSettings) {
    this.mode = settings.mode ?? DEFAULT_MODE;
    this.config = validateConfig(settings.config ?? configForMode(this.mode));
    this.rng = new Random(settings.seed);
    this.arena = new ArenaState(this.config.arena.rings);
    this.match = new MatchState(settings.seed, MODES[this.mode].teams);
    this.step = 1 / this.config.sim.stepHz;

    this.abilities = new AbilityService(this);
    this.damage = new DamageService(this);

    const brain = new BrainSystem(this, this.abilities);
    const stats = new StatsSystem(this);
    this.disposables.push(brain, stats);

    this.systems = [
      new MatchSystem(this, this.damage),
      new ZoneSystem(this),
      brain,
      new TacticSystem(this, this.abilities),
      new AbilitySystem(this),
      new StatusSystem(this),
      new MovementSystem(this),
      new CollisionSystem(this, this.damage, this.abilities),
      new SupportSystem(this, this.abilities),
      new PickupSystem(this, this.damage),
      new EliminationSystem(this, this.damage),
      stats,
    ];

    this.spawn(settings.ballCount);
  }

  private spawn(requested: number): void {
    const { minBalls, maxBalls, spawnRadius } = this.config.match;
    const count = Math.max(minBalls, Math.min(maxBalls, Math.round(requested)));
    createBumpers(this);

    const lineup = rollLineup(count, this.rng);
    const names = pickNames(count, this.rng);
    const hueOffset = this.rng.next();
    const angleOffset = this.rng.range(0, Math.PI * 2);
    for (let i = 0; i < count; i++) {
      const angle = angleOffset + (i / count) * Math.PI * 2;
      const r = spawnRadius * this.rng.range(0.75, 1.05);
      createBall(
        this,
        {
          pos: { x: Math.cos(angle) * r, z: Math.sin(angle) * r },
          dropHeight: 7 + this.rng.range(0, 5),
          index: i,
          total: count,
          archetype: lineup[i],
          name: names[i],
          // Teams take contiguous arcs of the spawn circle, so sides start facing off.
          team:
            this.match.teams > 0
              ? Math.floor((i * this.match.teams) / count)
              : null,
        },
        hueOffset,
      );
    }
    this.match.totalBalls = count;
    this.match.aliveCount = count;
  }

  /** Advance by real elapsed time (already scaled by game speed). Returns steps run. */
  advance(elapsed: number): number {
    this.accumulator += Math.min(
      elapsed,
      this.step * this.config.sim.maxStepsPerFrame,
    );
    let steps = 0;
    while (this.accumulator >= this.step) {
      this.tick();
      this.accumulator -= this.step;
      steps++;
    }
    return steps;
  }

  tick(): void {
    for (const system of this.systems) system.update(this.step);
    this.world.flush();
  }

  get stepSize(): number {
    return this.step;
  }

  dispose(): void {
    this.disposables.forEach((d) => d.dispose());
    this.bus.clear();
  }
}
