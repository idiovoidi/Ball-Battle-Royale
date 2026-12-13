import type { SimSystem } from "../../core/System";
import { len } from "../../core/Vec2";
import type { RingState } from "../../resources/ArenaState";
import type { SimContext } from "../../resources/SimContext";
import { guarded } from "../../utils/Decorators";

/** Collapses the arena from the outside in on a fixed schedule. */
export class ZoneSystem implements SimSystem {
  readonly name = "zone";
  private stepIndex = 0;
  /** Earliest time the next collapse may begin once few balls are left. */
  private pulledAt: number | null = null;

  constructor(private readonly ctx: SimContext) {}

  @guarded()
  update(): void {
    const { match, config, arena, bus } = this.ctx;
    if (!match.isCombatActive) return;

    const step = config.zone.schedule[this.stepIndex];
    const at = step ? this.collapseTime(step.at) : Infinity;
    match.nextCollapse = step ? { ring: step.ring, at } : null;

    if (step) {
      const ring = arena.rings[step.ring];
      const warnAt = at - config.zone.warnDuration;
      if (!ring.warned && match.battleTime >= warnAt) {
        ring.warned = true;
        bus.emit("ringWarning", {
          ring: ring.index,
          collapseIn: at - match.battleTime,
        });
      }
      if (!ring.collapsing && match.battleTime >= at) {
        this.beginCollapse(ring);
        this.stepIndex++;
        this.pulledAt = null;
      }
    }

    for (const ring of arena.rings) {
      if (!ring.collapsing) continue;
      for (const segment of ring.segments) {
        if (
          segment.solid &&
          segment.collapseAt !== null &&
          match.battleTime >= segment.collapseAt
        ) {
          segment.solid = false;
          bus.emit("segmentCollapsed", {
            ring: ring.index,
            segment: segment.index,
          });
        }
      }
    }
  }

  /**
   * Scheduled collapse time, pulled forward once few balls are left so the
   * endgame doesn't stall on a big empty arena.
   */
  private collapseTime(scheduled: number): number {
    const { match, config } = this.ctx;
    if (match.aliveCount > config.zone.fewLeft) return scheduled;
    if (this.pulledAt === null) {
      this.pulledAt =
        match.battleTime +
        config.zone.warnDuration +
        config.zone.fewLeftCollapseDelay;
    }
    return Math.min(scheduled, this.pulledAt);
  }

  private beginCollapse(ring: RingState): void {
    const { world, rng, config, match, bus } = this.ctx;
    ring.collapsing = true;
    const order = rng.shuffle(ring.segments.map((s) => s.index));
    order.forEach((segIndex, i) => {
      ring.segments[segIndex].collapseAt =
        match.battleTime + (i / order.length) * config.zone.collapseSpread;
    });
    bus.emit("ringCollapseStart", { ring: ring.index });

    for (const bumper of world.query("bumper")) {
      if (world.require(bumper, "bumper").ring === ring.index) {
        world.destroy(bumper);
        bus.emit("bumperRemoved", { bumper });
      }
    }
    for (const pickup of world.query("pickup", "transform")) {
      const pos = world.require(pickup, "transform").pos;
      if (this.ctx.arena.ringIndexAt(len(pos)) === ring.index) {
        world.destroy(pickup);
        bus.emit("pickupExpired", { pickup });
      }
    }
  }
}
