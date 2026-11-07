import type { GameWorld } from "../components";
import type { Config } from "../config/GameConfig";
import type { Random } from "../core/Random";
import type { GameBus } from "../events/GameEvents";
import type { ArenaState } from "./ArenaState";
import type { MatchState } from "./MatchState";
import type { Roster } from "./Roster";

/** Shared dependencies injected into every simulation system and service. */
export interface SimContext {
  readonly world: GameWorld;
  readonly bus: GameBus;
  readonly rng: Random;
  readonly config: Config;
  readonly arena: ArenaState;
  readonly match: MatchState;
  readonly roster: Roster;
}
