import type { Emotion, Intent, Rgb, TacticId } from "../components";
import type { ArchetypeId, Traits } from "../config/Archetypes";
import type { Entity } from "../core/World";
import type { EliminationCause } from "../events/GameEvents";

export interface RosterEntry {
  entity: Entity;
  name: string;
  color: Rgb;
  css: string;
  archetype: ArchetypeId;
  /** Team index in team modes; null in free-for-all. */
  team: number | null;
  traits: Traits;
  alive: boolean;
  hp: number;
  maxHp: number;
  stamina: number;
  kills: number;
  ringOutKills: number;
  damageDealt: number;
  damageTaken: number;
  hits: number;
  pickups: number;
  placement: number | null;
  cause: EliminationCause | null;
  killedBy: Entity | null;
  eliminatedAt: number | null;
  tactic: TacticId;
  intent: Intent;
  emotion: Emotion;
  grudge: Entity | null;
}

/**
 * Persistent per-ball record that outlives the entity, so the UI can show
 * placements and stats for eliminated balls.
 */
export class Roster {
  private readonly entries = new Map<Entity, RosterEntry>();

  add(entry: RosterEntry): void {
    this.entries.set(entry.entity, entry);
  }

  get(entity: Entity | null): RosterEntry | undefined {
    return entity === null ? undefined : this.entries.get(entity);
  }

  nameOf(entity: Entity | null): string {
    return this.get(entity)?.name ?? "???";
  }

  list(): RosterEntry[] {
    return [...this.entries.values()];
  }

  alive(): RosterEntry[] {
    return this.list().filter((e) => e.alive);
  }

  /** Alive first (kills desc, hp desc), then eliminated by placement. */
  standings(): RosterEntry[] {
    return this.list().sort((a, b) => {
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      if (a.alive) return b.kills - a.kills || b.hp / b.maxHp - a.hp / a.maxHp;
      return (a.placement ?? 99) - (b.placement ?? 99);
    });
  }
}
