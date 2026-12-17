import type { PickupKind } from "../../config/Pickups";
import { dot, len, normalize, sub, type Vec2 } from "../../core/Vec2";
import type { Entity } from "../../core/World";
import type { SimContext } from "../../resources/SimContext";
import { sameTeam } from "../match/Teams";

export interface SeenBall {
  e: Entity;
  pos: Vec2;
  vel: Vec2;
  dist: number;
  /** Unit vector from the observer to this ball. */
  dir: Vec2;
  hp: number;
  hpRatio: number;
  mass: number;
  radius: number;
  facing: number;
  edgeDist: number;
  bracing: boolean;
  stunned: boolean;
  /** Recently hit or currently hunting someone other than the observer. */
  engaged: boolean;
  isLeader: boolean;
  grudge: number;
}

export interface SeenPickup {
  e: Entity;
  kind: PickupKind;
  pos: Vec2;
  dist: number;
  edgeDist: number;
  warned: boolean;
}

export interface SelfView {
  e: Entity;
  pos: Vec2;
  hp: number;
  hpRatio: number;
  mass: number;
  radius: number;
  edgeDist: number;
  onWarnedRing: boolean;
  staminaRatio: number;
  shielded: boolean;
}

export interface Perception {
  self: SelfView;
  safeRadius: number;
  balls: SeenBall[];
  pickups: SeenPickup[];
}

const ENGAGED_WINDOW = 1.5;

/** Snapshot of what a ball knows about the arena when it thinks. */
export function perceive(ctx: SimContext, self: Entity): Perception {
  const { world, arena, match, config } = ctx;
  const safeRadius = arena.safeRadius();
  const t = world.require(self, "transform");
  const body = world.require(self, "body");
  const health = world.require(self, "health");
  const stamina = world.require(self, "stamina");
  const status = world.require(self, "status");
  const brain = world.require(self, "brain");

  const selfView: SelfView = {
    e: self,
    pos: t.pos,
    hp: health.hp,
    hpRatio: health.hp / health.max,
    mass: body.mass,
    radius: body.radius,
    edgeDist: safeRadius - len(t.pos),
    onWarnedRing: arena.isWarnedAt(t.pos),
    staminaRatio: stamina.value / stamina.max,
    shielded: status.shield > 0,
  };

  const balls: SeenBall[] = [];
  for (const other of world.query("transform", "body", "health", "brain")) {
    if (other === self || world.has(other, "falling")) continue;
    // Teammates are not targets or threats; they only get bumped into.
    if (sameTeam(world, self, other)) continue;
    const ot = world.require(other, "transform");
    const delta = sub(ot.pos, t.pos);
    const d = len(delta);
    if (d > config.ai.sightRange) continue;
    const ob = world.require(other, "body");
    const oh = world.require(other, "health");
    const obrain = world.require(other, "brain");
    const ostatus = world.get(other, "status");
    const engaged =
      match.time - oh.lastHitAt < ENGAGED_WINDOW ||
      (obrain.tactic === "hunt" &&
        obrain.target !== null &&
        obrain.target !== self);
    balls.push({
      e: other,
      pos: ot.pos,
      vel: ob.vel,
      dist: d,
      dir: normalize(delta),
      hp: oh.hp,
      hpRatio: oh.hp / oh.max,
      mass: ob.mass,
      radius: ob.radius,
      facing: ot.facing,
      edgeDist: safeRadius - len(ot.pos),
      bracing: world.get(other, "abilities")?.brace.active ?? false,
      stunned: (ostatus?.stun ?? 0) > 0,
      engaged,
      isLeader: match.killLeader === other,
      grudge: brain.grudges.get(other) ?? 0,
    });
  }
  balls.sort((a, b) => a.dist - b.dist);

  const pickups: SeenPickup[] = world.query("pickup", "transform").map((p) => {
    const pos = world.require(p, "transform").pos;
    return {
      e: p,
      kind: world.require(p, "pickup").kind,
      pos,
      dist: len(sub(pos, t.pos)),
      edgeDist: safeRadius - len(pos),
      warned: arena.isWarnedAt(pos),
    };
  });

  return { self: selfView, safeRadius, balls, pickups };
}

/** Whether a dash from `origin` along `dir` will pass through a circle at `pos`. */
export function isInDashLane(
  origin: Vec2,
  dir: Vec2,
  pos: Vec2,
  laneHalfWidth: number,
  maxRange: number,
): boolean {
  const rel = sub(pos, origin);
  const along = dot(rel, dir);
  if (along <= 0 || along > maxRange) return false;
  const lateral = Math.abs(rel.x * dir.z - rel.z * dir.x);
  return lateral < laneHalfWidth;
}
