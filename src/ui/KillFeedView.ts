import type { MatchSession } from "../app/MatchSession";
import { PICKUPS } from "../config/Pickups";
import type { Entity } from "../core/World";
import { el, Subscriptions, type MatchView } from "./dom";

const MAX_ENTRIES = 7;
const ENTRY_LIFE = 7;

/** Right-side feed of eliminations, kill streaks and notable events. */
export class KillFeedView implements MatchView {
  private readonly root: HTMLElement;
  private readonly subs = new Subscriptions();
  private readonly entries: { node: HTMLElement; age: number }[] = [];
  private session: MatchSession | null = null;

  constructor(parent: HTMLElement) {
    this.root = el("div", "killfeed", parent);
  }

  private tag(entity: Entity | null): HTMLElement {
    const entry = this.session?.roster.get(entity);
    const span = el("span", "feed-name", undefined, entry?.name ?? "???");
    if (entry) span.style.color = entry.css;
    return span;
  }

  private push(kind: string, ...parts: (HTMLElement | string)[]): void {
    const node = el("div", `feed-entry feed-${kind}`);
    for (const p of parts) node.append(p);
    this.root.prepend(node);
    this.entries.unshift({ node, age: 0 });
    while (this.entries.length > MAX_ENTRIES) this.entries.pop()?.node.remove();
  }

  bind(session: MatchSession): void {
    this.subs.clear();
    this.entries.forEach((e) => e.node.remove());
    this.entries.length = 0;
    this.session = session;
    const { bus, roster } = session;
    this.subs.add(
      bus.on("eliminated", ({ victim, killer, cause }) => {
        const verb = {
          knockout: "💥 popped",
          ringout: "🌀 rang out",
          decay: "☠ outlasted",
        }[cause];
        if (killer !== null) {
          this.push(cause, this.tag(killer), ` ${verb} `, this.tag(victim));
          const kills = roster.get(killer)?.kills ?? 0;
          if (kills >= 3)
            this.push(
              "streak",
              this.tag(killer),
              ` is on a ${kills}-kill rampage!`,
            );
        } else {
          const self = {
            knockout: "popped",
            ringout: "fell off the edge",
            decay: "faded away",
          }[cause];
          this.push(cause, this.tag(victim), ` ${self}`);
        }
      }),
      bus.on("killLeader", ({ entity }) => {
        if (entity !== null)
          this.push("leader", "👑 ", this.tag(entity), " takes the crown");
      }),
      bus.on("pickupCollected", ({ kind, collector }) => {
        if (kind === "heal") return;
        this.push(
          "pickup",
          this.tag(collector),
          ` grabbed ${PICKUPS[kind].icon} ${PICKUPS[kind].label}`,
        );
      }),
      bus.on("ringCollapseStart", () =>
        this.push("zone", "⚠ The arena is crumbling!"),
      ),
      bus.on("suddenDeath", () => this.push("zone", "☠ SUDDEN DEATH")),
    );
  }

  update(dt: number): void {
    for (let i = this.entries.length - 1; i >= 0; i--) {
      const e = this.entries[i];
      e.age += dt;
      if (e.age > ENTRY_LIFE) {
        e.node.remove();
        this.entries.splice(i, 1);
      } else if (e.age > ENTRY_LIFE - 1) {
        e.node.style.opacity = String(ENTRY_LIFE - e.age);
      }
    }
  }
}
