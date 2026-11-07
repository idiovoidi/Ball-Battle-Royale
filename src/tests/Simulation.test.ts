import { describe, expect, it } from "vitest";
import { MatchSession } from "../app/MatchSession";
import type { EliminationCause } from "../events/GameEvents";

const MAX_SIM_SECONDS = 240;

function runMatch(seed: number, ballCount = 16) {
  const session = new MatchSession({ ballCount, seed });
  const causes: Record<EliminationCause, number> = {
    knockout: 0,
    ringout: 0,
    decay: 0,
  };
  const eliminationTimes: number[] = [];
  let impacts = 0;
  let dashes = 0;
  let braces = 0;
  let dodges = 0;
  let pickups = 0;
  let blocked = 0;
  let backstabs = 0;
  session.bus.on("eliminated", (e) => {
    causes[e.cause]++;
    eliminationTimes.push(Math.round(session.match.battleTime));
  });
  session.bus.on("impact", (e) => {
    impacts++;
    if (e.tags.includes("blocked")) blocked++;
    if (e.tags.includes("backstab")) backstabs++;
  });
  session.bus.on("dashStarted", () => dashes++);
  session.bus.on("braced", () => braces++);
  session.bus.on("dodged", () => dodges++);
  session.bus.on("pickupCollected", () => pickups++);

  const maxTicks = MAX_SIM_SECONDS * session.config.sim.stepHz;
  for (let i = 0; i < maxTicks && session.match.phase !== "finished"; i++)
    session.tick();

  const result = {
    session,
    causes,
    eliminationTimes,
    stats: { impacts, dashes, braces, dodges, pickups, blocked, backstabs },
  };
  session.dispose();
  return result;
}

describe("headless match simulation", () => {
  it("is deterministic for a given seed", () => {
    const a = runMatch(1234, 10);
    const b = runMatch(1234, 10);
    expect(a.session.match.winner).toBe(b.session.match.winner);
    expect(a.eliminationTimes).toEqual(b.eliminationTimes);
    expect(a.stats).toEqual(b.stats);
  });

  it.each([1, 2, 3, 4, 5, 6])(
    "seed %i finishes with a single winner",
    (seed) => {
      const { session, causes, eliminationTimes, stats } = runMatch(seed);
      const winner = session.roster.get(session.match.winner);
      console.log(
        `seed ${seed}: ${session.match.endReason} at ${session.match.battleTime.toFixed(1)}s, ` +
          `winner ${winner?.name} (${winner?.archetype}, ${winner?.kills} kills)`,
        causes,
        stats,
        `eliminations at ${eliminationTimes.join(",")}`,
      );
      expect(session.match.phase).toBe("finished");
      expect(session.match.winner).not.toBeNull();
      expect(session.roster.alive().length).toBeLessThanOrEqual(1);
      expect(stats.impacts).toBeGreaterThan(20);
      expect(stats.dashes).toBeGreaterThan(10);
    },
  );
});
