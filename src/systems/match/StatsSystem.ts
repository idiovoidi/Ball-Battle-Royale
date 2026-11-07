import type { SimSystem } from "../../core/System";
import type { Entity } from "../../core/World";
import type { GameEvents } from "../../events/GameEvents";
import type { SimContext } from "../../resources/SimContext";
import { guarded } from "../../utils/Decorators";

/** Keeps the Roster in sync with live components and tracks the kill leader. */
export class StatsSystem implements SimSystem {
  readonly name = "stats";
  private readonly unsubscribers: (() => void)[] = [];

  constructor(private readonly ctx: SimContext) {
    const { bus } = ctx;
    this.unsubscribers.push(
      bus.on("damaged", (e) => this.onDamaged(e)),
      bus.on("eliminated", (e) => this.onEliminated(e)),
      bus.on("pickupCollected", (e) => {
        const entry = ctx.roster.get(e.collector);
        if (entry) entry.pickups++;
      }),
    );
  }

  private onDamaged({
    target,
    source,
    amount,
    absorbed,
  }: GameEvents["damaged"]): void {
    const victim = this.ctx.roster.get(target);
    if (victim) victim.damageTaken += amount;
    const attacker = this.ctx.roster.get(source);
    if (attacker && source !== target) {
      attacker.damageDealt += amount + absorbed;
      attacker.hits++;
    }
  }

  private onEliminated({
    victim,
    killer,
    cause,
    placement,
  }: GameEvents["eliminated"]): void {
    const entry = this.ctx.roster.get(victim);
    if (entry) {
      entry.alive = false;
      entry.hp = 0;
      entry.placement = placement;
      entry.cause = cause;
      entry.killedBy = killer;
      entry.eliminatedAt = this.ctx.match.battleTime;
    }
    const killerEntry = this.ctx.roster.get(killer);
    if (killerEntry) {
      killerEntry.kills++;
      if (cause === "ringout") killerEntry.ringOutKills++;
    }
  }

  @guarded()
  update(): void {
    const { world, roster, match, bus } = this.ctx;
    for (const e of world.query("health", "brain", "stamina")) {
      const entry = roster.get(e);
      if (!entry) continue;
      const health = world.require(e, "health");
      const brain = world.require(e, "brain");
      entry.hp = Math.max(0, health.hp);
      entry.maxHp = health.max;
      entry.stamina = world.require(e, "stamina").value;
      entry.tactic = brain.tactic;
      entry.intent = brain.intent;
      entry.emotion = brain.emotion;
      entry.grudge = this.topGrudge(brain.grudges);
    }

    const leader = this.findKillLeader(match.killLeader);
    if (leader !== match.killLeader) {
      match.killLeader = leader;
      bus.emit("killLeader", { entity: leader });
    }
  }

  private topGrudge(grudges: Map<Entity, number>): Entity | null {
    let best: Entity | null = null;
    let bestValue = 15;
    grudges.forEach((value, e) => {
      if (value > bestValue) {
        bestValue = value;
        best = e;
      }
    });
    return best;
  }

  private findKillLeader(current: Entity | null): Entity | null {
    const alive = this.ctx.roster.alive();
    const currentEntry = this.ctx.roster.get(current);
    let best = currentEntry?.alive ? currentEntry : undefined;
    for (const entry of alive) {
      if (entry.kills >= 2 && entry.kills > (best?.kills ?? 1)) best = entry;
    }
    return best?.entity ?? null;
  }

  dispose(): void {
    this.unsubscribers.forEach((u) => u());
  }
}
