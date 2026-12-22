import type { MatchSession } from "../app/MatchSession";
import type { Brain } from "../components";
import type { Traits } from "../config/Archetypes";
import { Random } from "../core/Random";
import type { FrameSystem } from "../core/System";
import { len, sub, type Vec2 } from "../core/Vec2";
import type { Entity } from "../core/World";
import type { GameEvents } from "../events/GameEvents";
import { sameTeam } from "../systems/match/Teams";
import { guarded } from "../utils/Decorators";
import {
  looking,
  VIEWER,
  type Feeling,
  type FeelingReader,
  type Gaze,
  type Gesture,
  type Mood,
} from "./Feeling";
import {
  POKE_ACTS,
  POKED_TOO_MUCH,
  TOO_MANY_POKES,
  VICTORY_ACTS,
  type Act,
} from "./Temperament";

/** Higher ranks interrupt lower ones. */
const Rank = {
  Notice: 1,
  Witness: 2,
  Personal: 3,
  Triumph: 4,
  Poke: 5,
  Finale: 6,
} as const;

interface Reaction {
  mood: Mood;
  gesture?: Gesture;
  gaze?: Gaze;
  emote?: string;
  thought?: string;
  rank: number;
  /** Seconds before it starts, so a crowd doesn't react in unison. */
  delay?: number;
  hold: number;
}

type Backdrop = Pick<Feeling, "mood" | "gesture" | "gaze" | "turn">;

interface Inner {
  feeling: Feeling;
  reaction: Reaction | null;
  left: number;
  queue: Reaction[];
  backdrop: Backdrop;
  thinkIn: number;
  glance: Gaze | null;
  glanceIn: number;
  /** Seconds spent scared at the edge. */
  edgeFear: number;
  dodging: boolean;
  greeted: number;
  pokes: number;
  sincePoke: number;
  rival: Entity | null;
  bogey: Entity | null;
}

/** Damage each way before two balls count as rivals. */
export const RIVAL_DAMAGE = 24;
/** One-sided damage before a ball is afraid of its attacker. */
const BOGEY_DAMAGE = 42;
const BOGEY_ANSWER = 12;
const WITNESS_RANGE = 8;
const MAX_WITNESSES = 5;
/** Only the closest few get a symbol, so a big moment stays readable. */
const MAX_WITNESS_EMOTES = 2;
/** Teammates who visibly mourn or cheer at once. */
const MAX_TEAM_REACTIONS = 3;
const HARD_HIT = 11;
const GREET_COOLDOWN = 7;

/**
 * Gives every ball an inner life for the viewer: what it feels, where it
 * looks and how it reacts to the others. It only reads the match and draws on
 * its own random stream, so the same seed always plays out the same.
 */
export class FeelingSystem implements FrameSystem, FeelingReader {
  private readonly inner = new Map<Entity, Inner>();
  private readonly dealt = new Map<string, number>();
  private readonly dashes = new Map<Entity, Entity | null>();
  private readonly rng: Random;
  private readonly unsubscribers: (() => void)[];
  /** The ball the viewer is following; it glances back now and then. */
  watched: Entity | null = null;

  constructor(private readonly session: MatchSession) {
    const { world, bus, match } = session;
    this.rng = new Random(match.seed ^ 0x5eed);
    for (const e of world.query("identity", "brain", "transform"))
      this.inner.set(e, this.wake());

    this.unsubscribers = [
      bus.on("damaged", (e) => this.onDamaged(e)),
      bus.on("impact", (e) => this.onImpact(e)),
      bus.on("dashStarted", ({ entity }) =>
        this.dashes.set(entity, world.get(entity, "brain")?.target ?? null),
      ),
      bus.on("bumperHit", ({ ball }) => {
        this.dashes.delete(ball);
        this.react(ball, {
          mood: "shocked",
          rank: Rank.Notice,
          hold: 0.5,
        });
      }),
      bus.on("fallStarted", ({ entity }) => this.onFall(entity)),
      bus.on("eliminated", (e) => this.onEliminated(e)),
      bus.on("pickupCollected", (e) => this.onPickup(e)),
      bus.on("killLeader", ({ entity }) => this.onLeader(entity)),
      bus.on("ringCollapseStart", () => this.onCollapse()),
      bus.on("matchPhase", ({ phase }) => {
        if (phase === "battle") this.onFight();
      }),
      bus.on("matchEnded", ({ winner }) => this.onEnd(winner)),
    ];
  }

  private wake(): Inner {
    return {
      feeling: {
        mood: "focused",
        gesture: null,
        gaze: null,
        turn: false,
        emote: null,
        thought: null,
      },
      reaction: null,
      left: 0,
      queue: [],
      backdrop: { mood: "focused", gesture: null, gaze: null, turn: false },
      thinkIn: this.rng.range(0, 0.2),
      glance: null,
      glanceIn: this.rng.range(0, 1.5),
      edgeFear: 0,
      dodging: false,
      greeted: 0,
      pokes: 0,
      sincePoke: Infinity,
      rival: null,
      bogey: null,
    };
  }

  of(entity: Entity): Feeling | undefined {
    return this.inner.get(entity)?.feeling;
  }

  rivalOf(entity: Entity): Entity | null {
    return this.inner.get(entity)?.rival ?? null;
  }

  /** The viewer tapped a ball: it notices, each in its own way. */
  poke(entity: Entity): void {
    const self = this.inner.get(entity);
    const archetype = this.archetype(entity);
    if (!self || !archetype) return;
    self.pokes = self.sincePoke < 2.5 ? self.pokes + 1 : 1;
    self.sincePoke = 0;
    const act =
      self.pokes >= TOO_MANY_POKES ? POKED_TOO_MUCH : POKE_ACTS[archetype];
    self.reaction = null; // a fresh tap restarts the act
    this.act(entity, act, null, {
      gaze: VIEWER,
      rank: Rank.Poke,
      hold: 1.5,
    });
    this.resolve(entity, self);
  }

  // --- Reactions -----------------------------------------------------------

  private react(e: Entity, r: Reaction): void {
    const self = this.inner.get(e);
    if (!self) return;
    if (r.delay && r.delay > 0) {
      if (self.queue.length < 4) self.queue.push({ ...r });
      return;
    }
    if (self.reaction && self.reaction.rank > r.rank && self.left > 0.15)
      return;
    self.reaction = r;
    self.left = r.hold;
  }

  private act(
    e: Entity,
    act: Act,
    about: Entity | null,
    how: Pick<Reaction, "rank" | "hold" | "gaze" | "delay">,
  ): void {
    this.react(e, {
      ...how,
      mood: act.mood,
      gesture: act.gesture,
      emote: act.emote,
      thought: act.thought.replace("{name}", this.name(about)),
    });
  }

  private onDamaged({
    target,
    source,
    amount,
    tags,
  }: GameEvents["damaged"]): void {
    if (source === null || source === target || tags.includes("decay")) return;
    const key = `${source}>${target}`;
    const given = (this.dealt.get(key) ?? 0) + amount;
    this.dealt.set(key, given);
    const answered = this.dealt.get(`${target}>${source}`) ?? 0;

    const a = this.inner.get(source);
    const b = this.inner.get(target);
    if (!a || !b) return;
    if (
      a.rival === null &&
      b.rival === null &&
      Math.min(given, answered) >= RIVAL_DAMAGE
    ) {
      a.rival = target;
      b.rival = source;
      a.bogey = a.bogey === target ? null : a.bogey;
      b.bogey = b.bogey === source ? null : b.bogey;
      for (const [me, them] of [
        [source, target],
        [target, source],
      ])
        this.react(me, {
          mood: "angry",
          gesture: "puff",
          gaze: looking(them),
          emote: "⚔️",
          thought: `${this.name(them)} is a rival now`,
          rank: Rank.Personal,
          delay: 0.35,
          hold: 1.6,
        });
    } else if (
      b.bogey === null &&
      b.rival !== source &&
      given >= BOGEY_DAMAGE &&
      answered < BOGEY_ANSWER
    ) {
      b.bogey = source;
      this.react(target, {
        mood: "scared",
        gesture: "shiver",
        gaze: looking(source),
        emote: "💦",
        thought: `Afraid of ${this.name(source)}`,
        rank: Rank.Personal,
        delay: 0.4,
        hold: 1.4,
      });
    }
  }

  private onImpact({ a, b, strength, point }: GameEvents["impact"]): void {
    this.dashes.delete(a);
    this.dashes.delete(b);
    if (strength < HARD_HIT) return;
    // A hard hit turns the heads of whoever isn't busy.
    for (const e of this.nearby(point, 9, [a, b]).slice(0, MAX_WITNESSES)) {
      if (!this.idle(e)) continue;
      const timid = this.traits(e).caution > 0.5;
      this.react(e, {
        mood: timid ? "shocked" : "curious",
        gesture: timid ? "flinch" : undefined,
        gaze: { at: "point", x: point.x, y: 0.8, z: point.z },
        rank: Rank.Notice,
        delay: this.rng.range(0.03, 0.18),
        hold: 0.8,
      });
    }
  }

  private onFall(victim: Entity): void {
    const pos = this.pos(victim);
    if (!pos) return;
    const crowd = this.nearby(pos, WITNESS_RANGE, [victim]);
    for (const [i, e] of crowd.slice(0, MAX_WITNESSES).entries()) {
      const { predation, caution } = this.traits(e);
      const friend = this.friends(e, victim);
      const cruel = !friend && predation > 0.7;
      this.react(e, {
        mood: cruel ? "gloating" : "shocked",
        gesture: cruel ? "laugh" : caution > 0.5 ? "shiver" : "peek",
        gaze: looking(victim),
        emote: i >= MAX_WITNESS_EMOTES ? undefined : cruel ? "👋" : "❗",
        thought: cruel
          ? `Waving goodbye to ${this.name(victim)}`
          : `Watching ${this.name(victim)} fall`,
        rank: Rank.Witness,
        delay: this.rng.range(0.05, 0.25),
        hold: 1.25,
      });
    }
  }

  private onEliminated({
    victim,
    killer,
    cause,
    pos,
  }: GameEvents["eliminated"]): void {
    const gone = this.inner.get(victim);
    this.inner.delete(victim);
    this.dashes.delete(victim);
    const spot: Gaze = {
      at: "point",
      x: pos.x,
      y: cause === "ringout" ? -4 : 0.4,
      z: pos.z,
    };
    const killerAlive = killer !== null && this.inner.has(killer);

    if (killerAlive) this.onVictory(killer, victim, spot);

    let watching = 0;
    let mourning = 0;
    let cheering = 0;
    for (const e of this.nearby(pos, Infinity, [victim, killer])) {
      const self = this.inner.get(e)!;
      const rival = self.rival === victim;
      const bogey = self.bogey === victim;
      if (rival) self.rival = null;
      if (bogey) self.bogey = null;

      if (this.friends(e, victim)) {
        if (++mourning > MAX_TEAM_REACTIONS) continue;
        this.react(e, {
          mood: "sad",
          gesture: "droop",
          gaze: spot,
          emote: "💔",
          thought: `Lost ${this.name(victim)}`,
          rank: Rank.Personal,
          delay: this.rng.range(0.1, 0.4),
          hold: 1.3,
        });
        if (killerAlive)
          this.react(e, {
            mood: "angry",
            gesture: "puff",
            gaze: looking(killer),
            thought: `${this.name(killer)} will pay for ${this.name(victim)}`,
            rank: Rank.Personal,
            delay: 1.75,
            hold: 1.1,
          });
      } else if (killerAlive && this.friends(e, killer)) {
        if (++cheering > MAX_TEAM_REACTIONS) continue;
        this.react(e, {
          mood: "cheering",
          gesture: "hop",
          gaze: looking(killer),
          emote: "👏",
          thought: `Cheering for ${this.name(killer)}`,
          rank: Rank.Witness,
          delay: this.rng.range(0.15, 0.5),
          hold: 1.1,
        });
      } else if (rival) {
        this.react(e, {
          mood: "sad",
          gesture: "droop",
          gaze: spot,
          emote: "💔",
          thought: `It won't be the same without ${this.name(victim)}`,
          rank: Rank.Personal,
          delay: 0.3,
          hold: 2,
        });
      } else if (bogey) {
        this.react(e, {
          mood: "cheering",
          gesture: "hop",
          gaze: spot,
          emote: "🎵",
          thought: `${this.name(victim)} is finally gone`,
          rank: Rank.Personal,
          delay: 0.3,
          hold: 1.6,
        });
      } else if (
        cause !== "ringout" && // falls already had their audience
        watching < MAX_WITNESSES &&
        len(sub(this.pos(e)!, pos)) < WITNESS_RANGE
      ) {
        watching++;
        const { caution, predation } = this.traits(e);
        this.react(e, {
          mood: caution > 0.5 ? "scared" : "shocked",
          gesture: predation > 0.7 ? undefined : "flinch",
          gaze: killerAlive && caution > 0.5 ? looking(killer) : spot,
          emote:
            watching > MAX_WITNESS_EMOTES
              ? undefined
              : caution > 0.5
                ? "💦"
                : "❗",
          thought: `Saw what happened to ${this.name(victim)}`,
          rank: Rank.Witness,
          delay: this.rng.range(0.03, 0.2),
          hold: 0.9,
        });
      }
    }
    if (gone?.rival !== null && gone?.rival !== undefined) {
      const rival = this.inner.get(gone.rival);
      if (rival?.rival === victim) rival.rival = null;
    }
  }

  private onVictory(killer: Entity, victim: Entity, spot: Gaze): void {
    const self = this.inner.get(killer)!;
    const archetype = this.archetype(killer)!;
    const name = this.name(victim);
    if (self.bogey === victim) {
      self.bogey = null;
      this.react(killer, {
        mood: "cheering",
        gesture: "hop",
        gaze: spot,
        emote: "✨",
        thought: `Stood up to ${name}!`,
        rank: Rank.Triumph,
        hold: 2,
      });
      return;
    }
    this.act(killer, VICTORY_ACTS[archetype], victim, {
      gaze: spot,
      rank: Rank.Triumph,
      hold: 1.8,
    });
    if (self.rival === victim) {
      self.rival = null;
      // Beating a rival is great, right up until they're gone.
      if (archetype !== "bully")
        this.react(killer, {
          mood: "sad",
          gesture: "droop",
          gaze: spot,
          emote: "💔",
          thought: `Beat ${name}. Misses them already`,
          rank: Rank.Triumph,
          delay: 1.8,
          hold: 1.5,
        });
    }
  }

  private onPickup({
    pickup,
    collector,
    pos,
  }: GameEvents["pickupCollected"]): void {
    const { world } = this.session;
    this.react(collector, {
      mood: "cheering",
      gesture: "hop",
      thought: "Finders keepers",
      rank: Rank.Witness,
      hold: 0.9,
    });
    for (const e of this.nearby(pos, 12, [collector])) {
      const wantedIt = world.get(e, "brain")?.pickup === pickup;
      const hoarder = this.traits(e).greed > 0.7 && !this.friends(e, collector);
      if (!wantedIt && !hoarder) continue;
      this.react(e, {
        mood: "sulky",
        gesture: "droop",
        gaze: looking(collector),
        emote: "💢",
        thought: `${this.name(collector)} got there first`,
        rank: Rank.Personal,
        delay: 0.1,
        hold: 1.4,
      });
    }
  }

  private onLeader(leader: Entity | null): void {
    if (leader === null) return;
    this.react(leader, {
      mood: "proud",
      gesture: "puff",
      gaze: VIEWER,
      thought: "Wearing the crown",
      rank: Rank.Triumph,
      delay: 1.9,
      hold: 1.3,
    });
    const jealous = this.nearby(this.pos(leader), 7, [leader])
      .filter((e) => !this.friends(e, leader))
      .slice(0, 2);
    for (const e of jealous)
      this.react(e, {
        mood: "sulky",
        gaze: looking(leader),
        thought: `Wants ${this.name(leader)}'s crown`,
        rank: Rank.Notice,
        delay: 2.2,
        hold: 1.2,
      });
  }

  private onCollapse(): void {
    const { world, arena } = this.session;
    for (const e of this.inner.keys()) {
      const pos = this.pos(e);
      if (!pos || world.has(e, "falling") || !arena.isWarnedAt(pos)) continue;
      this.react(e, {
        mood: "terrified",
        gesture: "shiver",
        gaze: { at: "point", x: pos.x * 1.1, y: -3, z: pos.z * 1.1 },
        emote: "❗",
        thought: "The floor is going!",
        rank: Rank.Personal,
        hold: 1.2,
      });
    }
  }

  private onFight(): void {
    for (const e of this.inner.keys()) {
      const { caution } = this.traits(e);
      const nervous = caution > 0.7;
      this.react(e, {
        mood: nervous ? "scared" : "determined",
        gesture: nervous ? "shiver" : "puff",
        rank: Rank.Witness,
        delay: this.rng.range(0, 0.25),
        hold: 0.9,
      });
    }
  }

  private onEnd(winner: Entity | null): void {
    for (const e of this.inner.keys()) {
      const self = this.inner.get(e)!;
      self.queue.length = 0;
      const won = winner !== null && (e === winner || this.friends(e, winner));
      if (!won) continue;
      this.react(e, {
        mood: "cheering",
        gaze: VIEWER,
        emote: "🎉",
        thought: "Won it all!",
        rank: Rank.Finale,
        hold: 1.3,
      });
      this.react(e, {
        mood: "winking",
        gaze: VIEWER,
        thought: "Won it all!",
        rank: Rank.Finale,
        delay: 1.3,
        hold: 1,
      });
      this.react(e, {
        mood: "cheering",
        thought: "Won it all!",
        rank: Rank.Finale,
        delay: 2.3,
        hold: 30,
      });
    }
  }

  // --- Every frame ---------------------------------------------------------

  @guarded()
  update(dt: number): void {
    if (dt <= 0) return;
    this.checkMisses();
    for (const [e, self] of this.inner) {
      self.sincePoke += dt;
      self.greeted = Math.max(0, self.greeted - dt);
      self.left -= dt;
      if (self.left <= 0) self.reaction = null;
      for (let i = self.queue.length - 1; i >= 0; i--) {
        const next = self.queue[i];
        next.delay = (next.delay ?? 0) - dt;
        if (next.delay > 0) continue;
        self.queue.splice(i, 1);
        this.react(e, { ...next, delay: 0 });
      }

      self.thinkIn -= dt;
      if (self.thinkIn <= 0) {
        const elapsed = 0.15 - self.thinkIn;
        self.thinkIn = 0.15;
        this.glanceAround(e, self, elapsed);
        self.backdrop = this.readBackdrop(e, self, elapsed);
      }
      this.resolve(e, self);
    }
  }

  /** A dash that ended without touching anyone is embarrassing. */
  private checkMisses(): void {
    const { world } = this.session;
    for (const [e, target] of this.dashes) {
      if (world.get(e, "abilities")?.dash.phase === "active") continue;
      this.dashes.delete(e);
      if (!this.inner.has(e) || world.has(e, "falling")) continue;
      const pos = this.pos(e)!;
      const at = target !== null ? this.pos(target) : null;
      const seen = at !== null && len(sub(at, pos)) < 7;
      this.react(e, {
        mood: "sheepish",
        gesture: "shake",
        gaze: VIEWER,
        emote: "💦",
        thought:
          target !== null
            ? `Missed ${this.name(target)}. Hopes nobody saw`
            : "Hopes nobody saw that",
        rank: Rank.Notice,
        hold: 1,
      });
      if (!seen || target === null) continue;
      const { cunning, predation, caution } = this.traits(target);
      const mocks = Math.max(cunning, predation) > 0.55;
      this.react(target, {
        mood: mocks ? "gloating" : caution > 0.4 ? "relieved" : "smug",
        gesture: mocks ? "laugh" : undefined,
        gaze: looking(e),
        emote: mocks ? "😂" : undefined,
        thought: mocks
          ? `Laughing at ${this.name(e)}'s miss`
          : `Dodged ${this.name(e)}`,
        rank: Rank.Notice,
        delay: 0.12,
        hold: 1,
      });
    }
  }

  /** Idle eyes wander: neighbours mostly, sometimes the viewer. */
  private glanceAround(e: Entity, self: Inner, dt: number): void {
    self.glanceIn -= dt;
    if (self.glanceIn > 0) return;
    self.glanceIn = this.rng.range(0.7, 2.2);
    const roll = this.rng.next();
    if (roll < (e === this.watched ? 0.4 : 0.07)) {
      self.glance = VIEWER;
      return;
    }
    const near = this.nearby(this.pos(e), 9, [e]);
    self.glance =
      roll < 0.8 && near.length > 0
        ? looking(near[Math.min(near.length - 1, this.rng.int(0, 2))])
        : null;
  }

  /** The feeling a ball settles into when nothing special is happening. */
  private readBackdrop(e: Entity, self: Inner, dt: number): Backdrop {
    const { world, arena, match } = this.session;
    const brain = world.require(e, "brain");
    const t = world.require(e, "transform");
    const traits = this.traits(e);
    const glance: Backdrop = {
      mood: "focused",
      gesture: null,
      gaze: self.glance,
      turn: true,
    };

    if (match.phase === "intro") {
      // Dropping in, then sizing each other up.
      return t.y > 1.5
        ? { ...glance, mood: "shocked", gaze: null }
        : { ...glance, mood: traits.caution > 0.7 ? "scared" : "focused" };
    }
    if (match.phase === "finished") return { ...glance, mood: "happy" };

    const edgeDist = arena.safeRadius() - len(t.pos);
    const overEdge = edgeDist < 1.4 && traits.caution > 0.3;
    if (overEdge) self.edgeFear += dt;
    else if (self.edgeFear > 0) {
      if (self.edgeFear > 0.7 && edgeDist > 2.2)
        this.react(e, {
          mood: "relieved",
          gesture: "droop",
          emote: "💨",
          thought: "Phew. That was close",
          rank: Rank.Notice,
          hold: 1,
        });
      if (edgeDist > 2.2) self.edgeFear = 0;
    }

    const evading = brain.tactic === "evade";
    if (evading && !self.dodging && brain.threat !== null)
      this.react(e, {
        mood: "shocked",
        gaze: looking(brain.threat),
        emote: "❗",
        rank: Rank.Witness,
        hold: 0.35,
      });
    self.dodging = evading;

    switch (brain.tactic) {
      case "evade":
        return {
          mood: "scared",
          gesture: null,
          gaze: brain.threat !== null ? looking(brain.threat) : null,
          turn: true,
        };
      case "flee": {
        // Runs one way, looks back the other.
        const chaser = this.nearby(t.pos, 9, [e])[0];
        return {
          mood: "scared",
          gesture: null,
          gaze: chaser !== undefined ? looking(chaser) : null,
          turn: false,
        };
      }
      case "hunt":
        return this.huntingFace(e, brain, self, traits);
      case "collect": {
        const at = brain.pickup !== null ? this.pos(brain.pickup) : null;
        return {
          mood: "eager",
          gesture: null,
          gaze: at ? { at: "point", x: at.x, y: 0.7, z: at.z } : null,
          turn: false,
        };
      }
    }

    const bogey = self.bogey !== null ? this.pos(self.bogey) : null;
    if (bogey && len(sub(bogey, t.pos)) < 5.5)
      return {
        mood: "scared",
        gesture: "shiver",
        gaze: looking(self.bogey!),
        turn: true,
      };
    if (overEdge)
      return {
        mood: "scared",
        gesture: "shiver",
        gaze: { at: "point", x: t.pos.x * 1.2, y: -4, z: t.pos.z * 1.2 },
        turn: true,
      };
    const rival = self.rival !== null ? this.pos(self.rival) : null;
    if (rival && len(sub(rival, t.pos)) < 9)
      return {
        mood: "angry",
        gesture: null,
        gaze: looking(self.rival!),
        turn: true,
      };

    if (self.greeted <= 0) this.greetTeammate(e, self, t.pos);

    const health = world.get(e, "health");
    if (health && health.hp / health.max < 0.3)
      return { ...glance, mood: "weary" };
    if (brain.tactic === "stalk" && brain.target !== null)
      return {
        mood: "scheming",
        gesture: null,
        gaze: looking(brain.target),
        turn: true,
      };
    if (match.killLeader === e) return { ...glance, mood: "smug" };
    return glance;
  }

  private huntingFace(
    e: Entity,
    brain: Brain,
    self: Inner,
    traits: Traits,
  ): Backdrop {
    const { world } = this.session;
    const target = brain.target;
    const health = target !== null ? world.get(target, "health") : undefined;
    const weak = health !== undefined && health.hp / health.max < 0.4;
    const personal =
      target !== null &&
      (self.rival === target || (brain.grudges.get(target) ?? 0) > 15);
    const rage = world.get(e, "status")?.rage ?? false;
    let mood: Mood = "determined";
    if (personal || rage) mood = "angry";
    else if (weak && traits.predation > 0.55) mood = "gloating";
    else if (traits.cunning > 0.7) mood = "scheming";
    else if (traits.aggression > 0.75) mood = "angry";
    return {
      mood,
      gesture: null,
      gaze: target !== null ? looking(target) : null,
      turn: false,
    };
  }

  private greetTeammate(e: Entity, self: Inner, pos: Vec2): void {
    if (this.session.match.teams === 0) return;
    const friend = this.nearby(pos, 2.6, [e]).find((o) => this.friends(e, o));
    const other = friend !== undefined ? this.inner.get(friend) : undefined;
    if (friend === undefined || !other || other.greeted > 0) return;
    self.greeted = other.greeted = GREET_COOLDOWN;
    for (const [me, them] of [
      [e, friend],
      [friend, e],
    ])
      this.react(me, {
        mood: "cheering",
        gesture: "nod",
        gaze: looking(them),
        emote: "👍",
        thought: `Got ${this.name(them)}'s back`,
        rank: Rank.Notice,
        hold: 0.9,
      });
  }

  /** Layers the body's state, the current reaction and the backdrop. */
  private resolve(e: Entity, self: Inner): void {
    const { world } = this.session;
    const out = self.feeling;
    const r = self.reaction;
    const emotion = world.get(e, "brain")?.emotion;
    const abilities = world.get(e, "abilities");
    const phase = abilities?.dash.phase ?? "ready";

    if (r) {
      out.mood = r.mood;
      out.gesture = r.gesture ?? null;
      out.gaze = r.gaze ?? self.backdrop.gaze;
      out.turn = true;
    } else {
      Object.assign(out, self.backdrop);
    }
    out.emote = r?.emote ?? null;
    out.thought = r?.thought ?? null;

    if (world.has(e, "falling")) {
      out.mood = "terrified";
      out.gesture = "shiver";
      out.gaze = VIEWER;
      out.turn = true;
    } else if (emotion === "dizzy") {
      out.mood = "dizzy";
      out.gesture = null;
    } else if (r && r.rank >= Rank.Poke) {
      return;
    } else if (emotion === "hurt") {
      out.mood = "hurt";
      out.gesture = null;
    } else if (phase !== "ready") {
      out.mood = phase === "active" ? "roaring" : "determined";
      out.gesture = null;
      const target = world.get(e, "brain")?.target ?? null;
      out.gaze = target !== null ? looking(target) : null;
      out.turn = false;
    } else if (abilities?.brace.active) {
      out.mood = "strained";
      out.gesture = null;
    }
  }

  // --- Helpers -------------------------------------------------------------

  private pos(e: Entity): Vec2 | null {
    return this.session.world.get(e, "transform")?.pos ?? null;
  }

  private name(e: Entity | null): string {
    return this.session.roster.nameOf(e);
  }

  private archetype(e: Entity) {
    return this.session.world.get(e, "personality")?.archetype;
  }

  private traits(e: Entity): Traits {
    return this.session.world.require(e, "personality").traits;
  }

  private friends(a: Entity, b: Entity): boolean {
    const { roster } = this.session;
    const team = roster.get(a)?.team ?? null;
    return (
      sameTeam(this.session.world, a, b) ||
      (team !== null && team === roster.get(b)?.team)
    );
  }

  private idle(e: Entity): boolean {
    const tactic = this.session.world.get(e, "brain")?.tactic;
    return (
      tactic === "idle" ||
      tactic === "wander" ||
      tactic === "stalk" ||
      tactic === "recenter"
    );
  }

  /** Standing balls within `range` of a point, nearest first. */
  private nearby(
    from: Vec2 | null,
    range: number,
    except: readonly (Entity | null)[],
  ): Entity[] {
    if (!from) return [];
    const { world } = this.session;
    const found: { e: Entity; d: number }[] = [];
    for (const e of this.inner.keys()) {
      if (except.includes(e) || world.has(e, "falling")) continue;
      const pos = this.pos(e);
      if (!pos) continue;
      const d = len(sub(pos, from));
      if (d <= range) found.push({ e, d });
    }
    return found.sort((x, y) => x.d - y.d).map((f) => f.e);
  }

  dispose(): void {
    this.unsubscribers.forEach((u) => u());
    this.inner.clear();
  }
}
