import type { SimSystem } from "../../core/System";
import type { Entity } from "../../core/World";
import type { MatchPhase } from "../../resources/MatchState";
import type { SimContext } from "../../resources/SimContext";
import { guarded } from "../../utils/Decorators";
import type { DamageService } from "../combat/DamageService";
import { teamOf } from "./Teams";

const DECAY_TICK = 0.5;

/** Match clock, countdown, sudden death and win conditions. */
export class MatchSystem implements SimSystem {
  readonly name = "match";
  private lastCountdown = Infinity;
  private decayTimer = 0;
  private endgameStartedAt: number | null = null;

  constructor(
    private readonly ctx: SimContext,
    private readonly damage: DamageService,
  ) {}

  @guarded()
  update(dt: number): void {
    const { match, config } = this.ctx;
    match.time += dt;
    match.phaseTime += dt;

    switch (match.phase) {
      case "intro":
        this.updateIntro();
        break;
      case "battle":
        match.battleTime += dt;
        if (
          match.aliveCount <= config.match.endgameBalls &&
          this.endgameStartedAt === null
        )
          this.endgameStartedAt = match.battleTime;
        if (
          match.battleTime >= config.match.suddenDeathAt ||
          (this.endgameStartedAt !== null &&
            match.battleTime - this.endgameStartedAt >=
              config.match.endgameSuddenDeathDelay)
        )
          this.enterSuddenDeath();
        this.checkWin();
        break;
      case "suddenDeath":
        match.battleTime += dt;
        this.applyDecay(dt);
        this.checkWin();
        break;
      case "finished":
        break;
    }
  }

  private updateIntro(): void {
    const { match, config, bus } = this.ctx;
    const remaining = config.match.introDuration - match.phaseTime;
    const value = Math.ceil(remaining);
    if (value <= 3 && value < this.lastCountdown && value > 0) {
      this.lastCountdown = value;
      bus.emit("countdown", { value });
    }
    if (remaining <= 0) {
      bus.emit("countdown", { value: 0 });
      this.setPhase("battle");
    }
  }

  private enterSuddenDeath(): void {
    const { world } = this.ctx;
    for (const e of world.query("status"))
      world.require(e, "status").rage = true;
    this.setPhase("suddenDeath");
    this.ctx.bus.emit("suddenDeath", {});
  }

  private applyDecay(dt: number): void {
    const { world, match, config } = this.ctx;
    this.decayTimer += dt;
    if (this.decayTimer < DECAY_TICK) return;
    this.decayTimer -= DECAY_TICK;
    const elapsed = match.phaseTime;
    const rate =
      config.suddenDeath.decayPerSecond +
      Math.floor(elapsed / 10) * config.suddenDeath.decayRampPer10s;
    for (const e of world.query("health")) {
      if (!world.has(e, "falling"))
        this.damage.apply(e, rate * DECAY_TICK, null, ["decay"]);
    }
  }

  private checkWin(): void {
    const { world, match, config, roster } = this.ctx;
    const alive = world.query("health", "identity");
    const falling = alive.filter((e) => world.has(e, "falling"));

    if (match.teams > 0 && alive.length > 1 && falling.length === 0) {
      const team = teamOf(world, alive[0]);
      if (team !== null && alive.every((e) => teamOf(world, e) === team)) {
        match.winningTeam = team;
        this.finish(this.healthiest(alive), "teamWin");
        return;
      }
    }

    if (alive.length <= 1 && falling.length === 0) {
      if (alive.length === 1) {
        if (match.teams > 0) match.winningTeam = teamOf(world, alive[0]);
        this.finish(alive[0], "lastStanding");
      } else {
        const best = roster.list().find((r) => r.placement === 1);
        this.finish(best?.entity ?? null, "draw");
      }
      return;
    }

    if (match.battleTime >= config.match.timeLimit) {
      const standing = alive.filter((e) => !world.has(e, "falling"));
      const winner = this.healthiest(standing);
      if (match.teams > 0 && winner !== null)
        match.winningTeam = teamOf(world, winner);
      this.finish(winner, "timeLimit");
    }
  }

  private healthiest(balls: Entity[]): Entity | null {
    const { world } = this.ctx;
    return balls.reduce<Entity | null>((best, e) => {
      if (best === null) return e;
      const h = world.require(e, "health");
      const hb = world.require(best, "health");
      return h.hp / h.max > hb.hp / hb.max ? e : best;
    }, null);
  }

  private finish(
    winner: Entity | null,
    reason: "lastStanding" | "teamWin" | "timeLimit" | "draw",
  ): void {
    const { match, roster, bus } = this.ctx;
    match.winner = winner;
    match.endReason = reason;
    const entry = roster.get(winner);
    if (entry) entry.placement = 1;
    this.setPhase("finished");
    bus.emit("matchEnded", { winner, reason });
  }

  private setPhase(phase: MatchPhase): void {
    const { match, bus } = this.ctx;
    const previous = match.phase;
    match.phase = phase;
    match.phaseTime = 0;
    bus.emit("matchPhase", { phase, previous });
  }
}
