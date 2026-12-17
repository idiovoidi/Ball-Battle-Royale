import type { MatchSession } from "../app/MatchSession";
import { TEAM_NAMES } from "../config/Modes";
import { ARCHETYPES } from "../config/Archetypes";
import {
  el,
  setText,
  Subscriptions,
  type GameActions,
  type MatchView,
} from "./dom";

const SHOW_DELAY = 2.2;

/** End-of-match podium with stats and the auto-next countdown. */
export class ResultsView implements MatchView {
  private readonly root: HTMLElement;
  private readonly subs = new Subscriptions();
  private readonly countdown: HTMLElement;
  private readonly body: HTMLElement;
  private session: MatchSession | null = null;
  private showIn = -1;
  private nextIn = 0;

  constructor(parent: HTMLElement, actions: GameActions) {
    this.root = el("div", "results panel hidden", parent);
    this.body = el("div", "results-body", this.root);
    const footer = el("div", "results-footer", this.root);
    this.countdown = el("span", "results-countdown", footer);
    const replay = el("button", "control-btn", footer, "⏮ Replay");
    replay.addEventListener("click", () => actions.replay());
    const next = el("button", "control-btn primary", footer, "Next match ▶");
    next.addEventListener("click", () => actions.newMatch());
  }

  /** Seconds until the game auto-starts the next match; set by Game. */
  setAutoNext(seconds: number): void {
    this.nextIn = seconds;
  }

  bind(session: MatchSession): void {
    this.subs.clear();
    this.session = session;
    this.root.classList.add("hidden");
    this.showIn = -1;
    this.subs.add(
      session.bus.on("matchEnded", () => (this.showIn = SHOW_DELAY)),
    );
  }

  private render(): void {
    const session = this.session!;
    const { roster, match } = session;
    const standings = roster
      .list()
      .sort((a, b) => (a.placement ?? 99) - (b.placement ?? 99));
    const winner = roster.get(match.winner);
    const team =
      match.winningTeam !== null ? TEAM_NAMES[match.winningTeam] : null;
    const reason = {
      lastStanding: "Last ball rolling",
      teamWin: `Team ${team ?? "?"} cleared the arena`,
      timeLimit: "Time ran out: healthiest ball wins",
      draw: "Everyone fell together",
    }[match.endReason ?? "draw"];

    this.body.replaceChildren();
    const head = el("div", "results-head", this.body);
    if (winner) {
      el("div", "results-trophy", head, "🏆");
      if (team !== null) {
        const banner = el("div", "results-team", head, `Team ${team} wins`);
        banner.style.color = winner.css;
      }
      const name = el("div", "results-winner", head, winner.name);
      name.style.color = winner.css;
      el(
        "div",
        "results-archetype",
        head,
        `${ARCHETYPES[winner.archetype].icon} ${ARCHETYPES[winner.archetype].label}`,
      );
    } else {
      el("div", "results-winner", head, "No survivors");
    }
    el(
      "div",
      "results-reason",
      head,
      `${reason} · ${Math.round(match.battleTime)}s`,
    );

    const table = el("div", "results-table", this.body);
    standings.slice(0, 5).forEach((entry, i) => {
      const row = el("div", "results-row", table);
      el("span", "results-rank", row, ["🥇", "🥈", "🥉"][i] ?? `#${i + 1}`);
      const name = el(
        "span",
        "results-name",
        row,
        `${ARCHETYPES[entry.archetype].icon} ${entry.name}`,
      );
      name.style.color = entry.css;
      el("span", "results-stat", row, `${entry.kills} kills`);
      el("span", "results-stat", row, `${Math.round(entry.damageDealt)} dmg`);
      el("span", "results-stat", row, `${entry.pickups} pickups`);
    });

    const awards = el("div", "results-awards", this.body);
    const best = (
      key: "damageDealt" | "ringOutKills" | "hits",
      label: string,
    ) => {
      const top = roster.list().reduce((a, b) => (b[key] > a[key] ? b : a));
      if (top[key] > 0)
        el(
          "div",
          "results-award",
          awards,
          `${label}: ${top.name} (${Math.round(top[key])})`,
        );
    };
    best("damageDealt", "💥 Most damage");
    best("ringOutKills", "🌀 Ring-out king");
    best("hits", "🎯 Most hits");
  }

  update(dt: number): void {
    if (this.showIn > 0) {
      this.showIn -= dt;
      if (this.showIn <= 0) {
        this.render();
        this.root.classList.remove("hidden");
      }
    }
    if (!this.root.classList.contains("hidden")) {
      setText(
        this.countdown,
        this.nextIn > 0 ? `Next match in ${Math.ceil(this.nextIn)}s` : "",
      );
    }
  }

  get visible(): boolean {
    return !this.root.classList.contains("hidden");
  }
}
