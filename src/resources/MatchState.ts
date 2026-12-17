import type { Entity } from "../core/World";

export type MatchPhase = "intro" | "battle" | "suddenDeath" | "finished";

/** Global match clock and status. Owned by MatchSystem, read by everyone. */
export class MatchState {
  phase: MatchPhase = "intro";
  /** Total simulated time since the match was created. */
  time = 0;
  /** Time since FIGHT (0 during intro). */
  battleTime = 0;
  phaseTime = 0;
  totalBalls = 0;
  aliveCount = 0;
  killLeader: Entity | null = null;
  winner: Entity | null = null;
  endReason: "lastStanding" | "teamWin" | "timeLimit" | "draw" | null = null;
  /** Team that won a team match, if any. */
  winningTeam: number | null = null;
  nextCollapse: { ring: number; at: number } | null = null;

  /**
   * @param teams number of teams; 0 means free-for-all.
   */
  constructor(
    readonly seed: number,
    readonly teams = 0,
  ) {}

  get isCombatActive(): boolean {
    return this.phase === "battle" || this.phase === "suddenDeath";
  }
}
