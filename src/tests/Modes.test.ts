import { describe, expect, it } from "vitest";
import { MatchSession } from "../app/MatchSession";
import { GameConfig, validateConfig } from "../config/GameConfig";
import {
  MODE_IDS,
  configForMode,
  parseMode,
  type ModeId,
} from "../config/Modes";
import { sameTeam, teamOf, teammateSeparation } from "../systems/match/Teams";

const SEEDS = [11, 22, 33, 44, 55, 66];

function play(seed: number, mode: ModeId, ballCount = 12) {
  const session = new MatchSession({ ballCount, seed, mode });
  let pickupsSpawned = 0;
  let friendlyDamage = 0;
  session.bus.on("pickupSpawned", () => pickupsSpawned++);
  session.bus.on("damaged", ({ target, source }) => {
    if (
      source !== null &&
      session.match.teams > 0 &&
      teamOf(session.world, target) === teamOf(session.world, source)
    )
      friendlyDamage++;
  });
  const teams = session.roster.list().map((r) => r.team);
  const maxTicks = 300 * session.config.sim.stepHz;
  for (let t = 0; t < maxTicks && session.match.phase !== "finished"; t++)
    session.tick();
  const result = {
    match: session.match,
    winner: session.roster.get(session.match.winner),
    survivors: session.roster.alive(),
    teams,
    pickupsSpawned,
    friendlyDamage,
  };
  session.dispose();
  return result;
}

describe("game modes", () => {
  it("classic uses the base config unchanged", () => {
    expect(configForMode("classic")).toEqual(GameConfig);
    expect(configForMode("classic")).not.toBe(GameConfig);
  });

  it("never mutates the shared base config", () => {
    const before = JSON.stringify(GameConfig);
    for (const id of MODE_IDS) configForMode(id);
    expect(JSON.stringify(GameConfig)).toBe(before);
  });

  it.each(MODE_IDS)("%s config is valid", (id) => {
    expect(() => validateConfig(configForMode(id))).not.toThrow();
  });

  it("parses mode names from the address bar", () => {
    expect(parseMode("blitz")).toBe("blitz");
    expect(parseMode(" Teams ")).toBe("teams");
    expect(parseMode("nope")).toBeNull();
    expect(parseMode("")).toBeNull();
    expect(parseMode(null)).toBeNull();
    expect(parseMode("__proto__")).toBeNull();
  });

  it("defaults a session to classic", () => {
    const session = new MatchSession({ ballCount: 8, seed: 1 });
    expect(session.mode).toBe("classic");
    expect(session.match.teams).toBe(0);
    expect(session.roster.list().every((r) => r.team === null)).toBe(true);
    session.dispose();
  });

  it("classic plays exactly as before for the same seed", () => {
    const a = new MatchSession({ ballCount: 10, seed: 99 });
    const b = new MatchSession({ ballCount: 10, seed: 99, mode: "classic" });
    for (let t = 0; t < 60 * 60; t++) {
      a.tick();
      b.tick();
    }
    expect(a.match.aliveCount).toBe(b.match.aliveCount);
    expect(a.roster.list().map((r) => r.hp)).toEqual(
      b.roster.list().map((r) => r.hp),
    );
    a.dispose();
    b.dispose();
  });

  describe("blitz", () => {
    it(
      "finishes clearly faster than classic on the same seeds",
      { timeout: 60_000 },
      () => {
        const classic = SEEDS.map((s) => play(s, "classic").match.battleTime);
        const blitz = SEEDS.map((s) => play(s, "blitz").match.battleTime);
        const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
        expect(avg(blitz)).toBeLessThan(avg(classic) * 0.8);
        for (const t of blitz)
          expect(t).toBeLessThanOrEqual(
            configForMode("blitz").match.timeLimit + 0.1,
          );
      },
    );
  });

  describe("chaos", () => {
    it("spawns far more pickups than classic", { timeout: 60_000 }, () => {
      const per = (mode: ModeId) =>
        SEEDS.map((s) => {
          const r = play(s, mode);
          return r.pickupsSpawned / Math.max(1, r.match.battleTime);
        }).reduce((a, b) => a + b, 0);
      expect(per("chaos")).toBeGreaterThan(per("classic") * 2.5);
    });

    it("puts more bumpers in the arena", () => {
      const session = new MatchSession({
        ballCount: 8,
        seed: 3,
        mode: "chaos",
      });
      expect(session.world.query("bumper")).toHaveLength(5);
      session.dispose();
    });
  });

  describe("teams", () => {
    it("splits the field into two even teams", () => {
      const session = new MatchSession({
        ballCount: 12,
        seed: 5,
        mode: "teams",
      });
      const teams = session.roster.list().map((r) => r.team);
      expect(teams.filter((t) => t === 0)).toHaveLength(6);
      expect(teams.filter((t) => t === 1)).toHaveLength(6);
      session.dispose();
    });

    it(
      "never lets teammates damage each other and ends with one team left",
      { timeout: 60_000 },
      () => {
        for (const seed of SEEDS) {
          const r = play(seed, "teams");
          expect(r.friendlyDamage, `seed ${seed}`).toBe(0);
          expect(r.match.phase).toBe("finished");
          if (r.match.endReason === "draw") continue;
          expect(r.match.winningTeam, `seed ${seed}`).not.toBeNull();
          expect(r.winner?.team).toBe(r.match.winningTeam);
          if (r.match.endReason !== "timeLimit")
            for (const s of r.survivors)
              expect(s.team, `seed ${seed}`).toBe(r.match.winningTeam);
        }
      },
    );

    it(
      "gives each team at least one win over a handful of seeds",
      { timeout: 60_000 },
      () => {
        const wins = [0, 0];
        for (const seed of [...SEEDS, 77, 88, 99, 111]) {
          const team = play(seed, "teams").match.winningTeam;
          if (team !== null) wins[team]++;
        }
        expect(wins[0]).toBeGreaterThan(0);
        expect(wins[1]).toBeGreaterThan(0);
      },
    );

    it("steers teammates apart, and nobody in free-for-all", () => {
      for (const mode of ["teams", "classic"] as const) {
        const session = new MatchSession({ ballCount: 12, seed: 5, mode });
        const { world } = session;
        const [a, ...rest] = session.roster.list();
        const b = rest.find((r) => r.team === a.team) ?? rest[0];
        const pa = world.require(a.entity, "transform").pos;
        const pb = world.require(b.entity, "transform").pos;
        pb.x = pa.x + 1.6;
        pb.z = pa.z;
        const push = teammateSeparation(
          world,
          a.entity,
          pa,
          world.require(a.entity, "body").radius,
        );
        if (mode === "teams") expect(push.x).toBeLessThan(0);
        else expect(push).toEqual({ x: 0, z: 0 });
        session.dispose();
      }
    });

    it(
      "rarely sees a ball pushed off by its own teammate",
      { timeout: 60_000 },
      () => {
        let byTeammate = 0;
        let eliminations = 0;
        for (const seed of SEEDS) {
          const session = new MatchSession({
            ballCount: 12,
            seed,
            mode: "teams",
          });
          const { world } = session;
          const lastTouch = new Map<number, { t: number; mate: boolean }>();
          session.bus.on("eliminated", ({ victim, cause }) => {
            eliminations++;
            const touch = lastTouch.get(victim);
            if (
              cause === "ringout" &&
              touch?.mate &&
              session.match.time - touch.t <= 3
            )
              byTeammate++;
          });
          const maxTicks = 300 * session.config.sim.stepHz;
          for (
            let t = 0;
            t < maxTicks && session.match.phase !== "finished";
            t++
          ) {
            session.tick();
            const balls = world
              .query("transform", "body")
              .filter((e) => !world.has(e, "falling"));
            for (let i = 0; i < balls.length; i++)
              for (let j = i + 1; j < balls.length; j++) {
                const pa = world.require(balls[i], "transform").pos;
                const pb = world.require(balls[j], "transform").pos;
                const r =
                  world.require(balls[i], "body").radius +
                  world.require(balls[j], "body").radius +
                  0.05;
                if ((pa.x - pb.x) ** 2 + (pa.z - pb.z) ** 2 >= r * r) continue;
                const touch = {
                  t: session.match.time,
                  mate: sameTeam(world, balls[i], balls[j]),
                };
                lastTouch.set(balls[i], touch);
                lastTouch.set(balls[j], touch);
              }
          }
          session.dispose();
        }
        expect(eliminations).toBeGreaterThan(0);
        expect(byTeammate / eliminations).toBeLessThan(0.08);
      },
    );
  });
});
