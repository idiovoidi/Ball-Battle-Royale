import type { MatchSession } from "../app/MatchSession";
import { el, formatTime, setText, type MatchView } from "./dom";

const RING_NAMES = [
  "the core",
  "the inner ring",
  "the middle ring",
  "the outer ring",
];

/** Top-centre match status: phase, clock, survivors and the next collapse. */
export class HudView implements MatchView {
  private readonly root: HTMLElement;
  private readonly phase: HTMLElement;
  private readonly clock: HTMLElement;
  private readonly alive: HTMLElement;
  private readonly zone: HTMLElement;
  private readonly zoneLabel: HTMLElement;
  private readonly zoneFill: HTMLElement;
  private session: MatchSession | null = null;

  constructor(parent: HTMLElement) {
    this.root = el("div", "hud panel", parent);
    const row = el("div", "hud-row", this.root);
    this.phase = el("span", "hud-phase", row);
    this.clock = el("span", "hud-clock", row);
    this.alive = el("span", "hud-alive", row);
    this.zone = el("div", "hud-zone", this.root);
    this.zoneLabel = el("div", "hud-zone-label", this.zone);
    this.zoneFill = el(
      "div",
      "hud-zone-fill",
      el("div", "hud-zone-bar", this.zone),
    );
  }

  bind(session: MatchSession): void {
    this.session = session;
  }

  update(): void {
    const s = this.session;
    if (!s) return;
    const { match, config } = s;

    const phaseLabel = {
      intro: "GET READY",
      battle: "BATTLE",
      suddenDeath: "SUDDEN DEATH",
      finished: "MATCH OVER",
    }[match.phase];
    setText(this.phase, phaseLabel);
    this.root.dataset.phase = match.phase;
    setText(
      this.clock,
      match.phase === "intro"
        ? "0:00"
        : formatTime(config.match.timeLimit - match.battleTime),
    );
    setText(this.alive, `● ${match.aliveCount} / ${match.totalBalls}`);

    const next = match.nextCollapse;
    if (match.phase === "suddenDeath") {
      this.zone.dataset.state = "danger";
      setText(this.zoneLabel, "Everyone is decaying, finish it!");
      this.zoneFill.style.width = "100%";
    } else if (next && match.phase !== "finished") {
      const remaining = next.at - match.battleTime;
      const warn = remaining <= config.zone.warnDuration;
      this.zone.dataset.state = warn ? "warn" : "calm";
      setText(
        this.zoneLabel,
        `${warn ? "⚠ " : ""}${RING_NAMES[next.ring] ?? "Ring"} falls in ${Math.max(0, Math.ceil(remaining))}s`,
      );
      this.zoneFill.style.width = `${Math.max(0, Math.min(1, 1 - remaining / next.at)) * 100}%`;
    } else if (match.phase !== "finished") {
      const remaining = config.match.suddenDeathAt - match.battleTime;
      this.zone.dataset.state = remaining < 10 ? "warn" : "calm";
      setText(
        this.zoneLabel,
        `Sudden death in ${Math.max(0, Math.ceil(remaining))}s`,
      );
      this.zoneFill.style.width = `${Math.max(0, Math.min(1, match.battleTime / config.match.suddenDeathAt)) * 100}%`;
    } else {
      this.zone.dataset.state = "calm";
      setText(this.zoneLabel, "");
      this.zoneFill.style.width = "0%";
    }
  }
}
