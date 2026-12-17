import { MatchSession } from "../app/MatchSession";
import type { ArchetypeId } from "../config/Archetypes";
import { DEFAULT_MODE, type ModeId } from "../config/Modes";
import type { EliminationCause } from "../events/GameEvents";

export interface BalanceReport {
  matches: number;
  mode: ModeId;
  /** Wins per team index (team modes only). */
  teamWins: Record<number, number>;
  /** Wins per archetype. */
  wins: Partial<Record<ArchetypeId, number>>;
  /** Times each archetype started a match. */
  starts: Partial<Record<ArchetypeId, number>>;
  /** Win share per start, so 1 means exactly a fair share. */
  winIndex: Partial<Record<ArchetypeId, number>>;
  causes: Record<EliminationCause, number>;
  draws: number;
  /** Match length in seconds of battle time. */
  duration: { p10: number; median: number; p90: number; max: number };
  /** Median battle time when half the field is out. */
  halfOutMedian: number;
  /** Median seconds between the last two eliminations. */
  finalGapMedian: number;
}

const quantile = (values: number[], p: number): number => {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (sorted.length === 0) return NaN;
  return sorted[Math.floor(p * (sorted.length - 1))];
};

/** Runs headless matches and summarises balance and pacing. Deterministic for a given seed list. */
export function runBalance(
  matches: number,
  {
    ballCount = 16,
    seedBase = 7919,
    maxSeconds = 300,
    mode = DEFAULT_MODE as ModeId,
  } = {},
): BalanceReport {
  const wins: Partial<Record<ArchetypeId, number>> = {};
  const starts: Partial<Record<ArchetypeId, number>> = {};
  const causes: Record<EliminationCause, number> = {
    knockout: 0,
    ringout: 0,
    decay: 0,
  };
  const durations: number[] = [];
  const halfOut: number[] = [];
  const finalGaps: number[] = [];
  let draws = 0;
  const teamWins: Record<number, number> = {};

  for (let i = 1; i <= matches; i++) {
    const session = new MatchSession({ ballCount, seed: i * seedBase, mode });
    const times: number[] = [];
    session.bus.on("eliminated", (e) => {
      causes[e.cause]++;
      times.push(session.match.battleTime);
    });
    for (const entry of session.roster.list())
      starts[entry.archetype] = (starts[entry.archetype] ?? 0) + 1;

    const maxTicks = maxSeconds * session.config.sim.stepHz;
    for (let t = 0; t < maxTicks && session.match.phase !== "finished"; t++)
      session.tick();

    const winner = session.roster.get(session.match.winner);
    if (session.match.endReason === "draw") draws++;
    const team = session.match.winningTeam;
    if (team !== null) teamWins[team] = (teamWins[team] ?? 0) + 1;
    if (winner) wins[winner.archetype] = (wins[winner.archetype] ?? 0) + 1;
    durations.push(session.match.battleTime);
    times.sort((a, b) => a - b);
    halfOut.push(times[Math.floor(ballCount / 2) - 1] ?? NaN);
    if (times.length >= 2)
      finalGaps.push(times[times.length - 1] - times[times.length - 2]);
    session.dispose();
  }

  const winIndex: Partial<Record<ArchetypeId, number>> = {};
  for (const id of Object.keys(starts) as ArchetypeId[]) {
    const fairWins = (starts[id] ?? 0) / ballCount;
    winIndex[id] = fairWins > 0 ? (wins[id] ?? 0) / fairWins : 0;
  }

  return {
    matches,
    mode,
    teamWins,
    wins,
    starts,
    winIndex,
    causes,
    draws,
    duration: {
      p10: quantile(durations, 0.1),
      median: quantile(durations, 0.5),
      p90: quantile(durations, 0.9),
      max: quantile(durations, 1),
    },
    halfOutMedian: quantile(halfOut, 0.5),
    finalGapMedian: quantile(finalGaps, 0.5),
  };
}

/** Plain-text table of a report, for the console. */
export function formatBalance(report: BalanceReport): string {
  const total = Object.values(report.wins).reduce((a, b) => a + (b ?? 0), 0);
  const rows = (Object.keys(report.starts) as ArchetypeId[])
    .sort((a, b) => (report.wins[b] ?? 0) - (report.wins[a] ?? 0))
    .map((id) => {
      const w = report.wins[id] ?? 0;
      const share = total ? ((w / report.matches) * 100).toFixed(1) : "0";
      return `  ${id.padEnd(11)} ${String(w).padStart(4)} wins  ${share.padStart(5)}%  index ${(report.winIndex[id] ?? 0).toFixed(2)}`;
    });
  const c = report.causes;
  const all = c.knockout + c.ringout + c.decay || 1;
  const pct = (n: number) => `${Math.round((n / all) * 100)}%`;
  const d = report.duration;
  const teams = Object.entries(report.teamWins)
    .map(([t, n]) => `team ${t}: ${n}`)
    .join(", ");
  return [
    `${report.matches} ${report.mode} matches, ${report.draws} draws`,
    ...(teams ? [`  team wins: ${teams}`] : []),
    ...rows,
    `  causes: ringout ${pct(c.ringout)}, knockout ${pct(c.knockout)}, decay ${pct(c.decay)}`,
    `  length: p10 ${d.p10.toFixed(0)}s, median ${d.median.toFixed(0)}s, p90 ${d.p90.toFixed(0)}s, max ${d.max.toFixed(0)}s`,
    `  half out by ${report.halfOutMedian.toFixed(0)}s (median), final gap ${report.finalGapMedian.toFixed(1)}s (median)`,
  ].join("\n");
}
