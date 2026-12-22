import type { MatchSession } from "../app/MatchSession";
import { ARCHETYPES } from "../config/Archetypes";
import type { Entity } from "../core/World";
import { el, setText, type GameActions, type MatchView } from "./dom";

interface Row {
  node: HTMLElement;
  rank: HTMLElement;
  icon: HTMLElement;
  name: HTMLElement;
  hpFill: HTMLElement;
  kills: HTMLElement;
}

const REFRESH = 0.25;

/** Left-side live leaderboard; clicking a row follows that ball. */
export class StandingsView implements MatchView {
  private readonly root: HTMLElement;
  private readonly list: HTMLElement;
  private readonly rows = new Map<Entity, Row>();
  private session: MatchSession | null = null;
  private followed: Entity | null = null;
  private timer = 0;

  constructor(
    parent: HTMLElement,
    private readonly actions: GameActions,
    onPick: () => void,
  ) {
    this.root = el("div", "standings panel", parent);
    el("div", "panel-title", this.root, "Standings");
    this.list = el("div", "standings-list", this.root);
    this.list.addEventListener("click", onPick);
  }

  setFollowed(entity: Entity | null): void {
    this.followed = entity;
    this.rows.forEach((row, e) =>
      row.node.classList.toggle("followed", e === entity),
    );
    // The list may scroll once the focus card takes the space below it.
    if (entity !== null)
      this.rows.get(entity)?.node.scrollIntoView({ block: "nearest" });
  }

  bind(session: MatchSession): void {
    this.session = session;
    this.rows.forEach((r) => r.node.remove());
    this.rows.clear();
    this.timer = REFRESH;
  }

  private rowFor(entity: Entity): Row {
    let row = this.rows.get(entity);
    if (!row) {
      const node = el("div", "standing-row", this.list);
      node.addEventListener("click", () =>
        this.actions.follow(
          this.followed === entity || !this.session?.roster.get(entity)?.alive
            ? null
            : entity,
        ),
      );
      row = {
        node,
        rank: el("span", "standing-rank", node),
        icon: el("span", "standing-icon", node),
        name: el("span", "standing-name", node),
        hpFill: el("div", "bar-fill", el("div", "standing-hp bar", node)),
        kills: el("span", "standing-kills", node),
      };
      this.rows.set(entity, row);
    }
    return row;
  }

  update(dt: number): void {
    const session = this.session;
    if (!session) return;
    this.timer += dt;
    if (this.timer < REFRESH) return;
    this.timer = 0;

    const leader = session.match.killLeader;
    session.roster.standings().forEach((entry, i) => {
      const row = this.rowFor(entry.entity);
      if (this.list.children[i] !== row.node)
        this.list.insertBefore(row.node, this.list.children[i] ?? null);
      setText(
        row.rank,
        entry.alive ? String(i + 1) : `#${entry.placement ?? "-"}`,
      );
      setText(row.icon, ARCHETYPES[entry.archetype].icon);
      setText(row.name, `${entry.entity === leader ? "👑 " : ""}${entry.name}`);
      row.name.style.color = entry.css;
      row.hpFill.style.width = `${entry.alive ? Math.max(0, (entry.hp / entry.maxHp) * 100) : 0}%`;
      row.hpFill.style.background = entry.css;
      setText(row.kills, entry.kills > 0 ? `${entry.kills}✖` : "");
      row.node.classList.toggle("dead", !entry.alive);
      row.node.classList.toggle("followed", entry.entity === this.followed);
      row.node.title = `${ARCHETYPES[entry.archetype].label}: ${ARCHETYPES[entry.archetype].blurb}`;
    });
  }
}
