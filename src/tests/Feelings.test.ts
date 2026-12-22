import { describe, expect, it } from "vitest";
import { MatchSession } from "../app/MatchSession";
import { ARCHETYPE_IDS } from "../config/Archetypes";
import type { ModeId } from "../config/Modes";
import { angleDiff } from "../core/Vec2";
import type { Entity } from "../core/World";
import { FeelingSystem, RIVAL_DAMAGE } from "../feelings/FeelingSystem";
import { POKE_ACTS, POKED_TOO_MUCH } from "../feelings/Temperament";
import { headAngle } from "../render/ball/Acting";

const DT = 1 / 60;

function setup(mode: ModeId = "classic", ballCount = 8, seed = 5) {
  const session = new MatchSession({ seed, ballCount, mode });
  const feelings = new FeelingSystem(session);
  const balls = session.world.query("identity");
  const hit = (source: Entity, target: Entity, amount: number) =>
    session.bus.emit("damaged", {
      source,
      target,
      amount,
      absorbed: 0,
      tags: [],
      pos: { x: 0, z: 0 },
    });
  /** Lets feelings play out without the match moving on. */
  const wait = (seconds: number) => {
    for (let t = 0; t < seconds; t += DT) feelings.update(DT);
  };
  const knockOut = (victim: Entity, killer: Entity) => {
    session.bus.emit("eliminated", {
      victim,
      killer,
      cause: "knockout",
      pos: { x: 0, z: 0 },
      placement: 2,
    });
    session.world.destroy(victim);
    session.world.flush();
  };
  return { session, feelings, balls, hit, wait, knockOut };
}

function play(mode: ModeId, seed: number, withFeelings: boolean) {
  const session = new MatchSession({ seed, ballCount: 12, mode });
  const feelings = withFeelings ? new FeelingSystem(session) : null;
  for (let i = 0; i < 60 * 180 && session.match.phase !== "finished"; i++) {
    session.tick();
    feelings?.update(DT);
    if (i % 200 === 0)
      for (const e of session.world.query("identity")) feelings?.poke(e);
  }
  return session.roster
    .list()
    .map((r) => [r.name, r.placement, r.kills, r.damageDealt, r.eliminatedAt]);
}

describe("FeelingSystem", () => {
  it.each(["classic", "teams"] as const)(
    "never changes the result of a %s match",
    { timeout: 30_000 },
    (mode) => {
      expect(play(mode, 11, true)).toEqual(play(mode, 11, false));
    },
  );

  it("makes rivals of two balls that keep trading hits", () => {
    const { feelings, balls, hit, wait } = setup();
    const [a, b] = balls;
    hit(a, b, RIVAL_DAMAGE);
    expect(feelings.rivalOf(a)).toBeNull();
    hit(b, a, RIVAL_DAMAGE);
    expect(feelings.rivalOf(a)).toBe(b);
    expect(feelings.rivalOf(b)).toBe(a);
    wait(0.6);
    expect(feelings.of(a)).toMatchObject({
      mood: "angry",
      emote: "⚔️",
      gaze: { at: "ball", ball: b },
    });
  });

  it("mourns a rival someone else knocked out, and forgets them", () => {
    const { feelings, balls, hit, wait, knockOut } = setup();
    const [a, b, c] = balls;
    hit(a, b, RIVAL_DAMAGE);
    hit(b, a, RIVAL_DAMAGE);
    wait(3);
    knockOut(b, c);
    wait(0.6);
    expect(feelings.of(a)).toMatchObject({ mood: "sad", emote: "💔" });
    expect(feelings.rivalOf(a)).toBeNull();
    expect(feelings.of(b)).toBeUndefined();
  });

  it("fears a ball that beats it up unanswered, and celebrates when it's gone", () => {
    const { feelings, balls, hit, wait, knockOut } = setup();
    const [a, b, c] = balls;
    hit(b, a, 60);
    wait(0.8);
    expect(feelings.of(a)).toMatchObject({
      mood: "scared",
      gaze: { at: "ball", ball: b },
    });
    knockOut(b, c);
    wait(0.8);
    expect(feelings.of(a)?.mood).toBe("cheering");
  });

  it("looks sheepish after a dash that hits nobody", () => {
    const { session, feelings, balls, wait } = setup();
    session.bus.emit("dashStarted", { entity: balls[0], dir: { x: 1, z: 0 } });
    wait(0.1);
    expect(feelings.of(balls[0])?.mood).toBe("sheepish");
  });

  it("answers a tap in character, until tapped too often", () => {
    const { session, feelings, balls } = setup();
    const e = balls[0];
    const { archetype } = session.world.require(e, "personality");
    feelings.poke(e);
    expect(feelings.of(e)).toMatchObject({
      mood: POKE_ACTS[archetype].mood,
      thought: POKE_ACTS[archetype].thought,
      gaze: { at: "viewer" },
    });
    for (let i = 0; i < 3; i++) feelings.poke(e);
    expect(feelings.of(e)?.thought).toBe(POKED_TOO_MUCH.thought);
    expect(Object.keys(POKE_ACTS).sort()).toEqual([...ARCHETYPE_IDS].sort());
  });

  it("has teammates mourn, then glare at whoever did it", () => {
    const { session, feelings, balls, wait, knockOut } = setup("teams");
    const team = (e: Entity) => session.world.require(e, "identity").team;
    const victim = balls[0];
    const killer = balls.find((e) => team(e) !== team(victim))!;
    const friends = balls.filter(
      (e) => e !== victim && team(e) === team(victim),
    );
    knockOut(victim, killer);
    wait(0.7);
    expect(friends.some((e) => feelings.of(e)?.mood === "sad")).toBe(true);
    wait(1.4);
    expect(
      friends.some((e) => {
        const f = feelings.of(e);
        return (
          f?.mood === "angry" && f.gaze?.at === "ball" && f.gaze.ball === killer
        );
      }),
    ).toBe(true);
  });
});

describe("headAngle", () => {
  it("never turns a face away from the viewer", () => {
    for (let wanted = -Math.PI; wanted <= Math.PI; wanted += 0.1)
      for (const viewer of [-3, -1, 0, 2, 3.1]) {
        const head = headAngle(wanted, viewer, viewer);
        expect(Math.abs(angleDiff(viewer, head))).toBeLessThan(0.86);
      }
  });

  it("keeps to one side when the target is straight behind", () => {
    const left = headAngle(Math.PI - 0.1, 0, -0.5);
    const right = headAngle(-Math.PI + 0.1, 0, 0.5);
    expect(left).toBeLessThan(0);
    expect(right).toBeGreaterThan(0);
  });
});
