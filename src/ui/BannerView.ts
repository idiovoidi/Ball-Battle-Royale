import { MODES, TEAM_NAMES } from "../config/Modes";
import type { MatchSession } from "../app/MatchSession";
import { el, Subscriptions, type MatchView } from "./dom";

/** Big centre-screen announcements: countdown, FIGHT, collapses, sudden death. */
export class BannerView implements MatchView {
  private readonly root: HTMLElement;
  private readonly subs = new Subscriptions();
  private timer = 0;

  constructor(parent: HTMLElement) {
    this.root = el("div", "banner", parent);
  }

  show(text: string, kind = "", duration = 1.4, sub = ""): void {
    this.root.className = `banner show ${kind}`;
    this.root.replaceChildren(el("div", "banner-main", undefined, text));
    if (sub) this.root.append(el("div", "banner-sub", undefined, sub));
    void this.root.offsetWidth;
    this.root.classList.add("animate");
    this.timer = duration;
  }

  bind(session: MatchSession): void {
    this.subs.clear();
    this.root.className = "banner";
    const { bus, roster, match } = session;
    const mode = MODES[session.mode];
    this.show(
      session.mode === "classic"
        ? `${match.totalBalls} BALLS ENTER`
        : `${mode.label.toUpperCase()}: ${match.totalBalls} BALLS`,
      "intro",
      2,
      session.mode === "classic" ? "Only one rolls away" : mode.blurb,
    );
    this.subs.add(
      bus.on("countdown", ({ value }) =>
        value > 0
          ? this.show(String(value), "count", 0.9)
          : this.show("FIGHT!", "fight", 1.2),
      ),
      bus.on("ringWarning", ({ collapseIn }) =>
        this.show(
          "THE RING IS CRUMBLING",
          "warn",
          1.8,
          `Get to the centre! ${Math.ceil(collapseIn)}s`,
        ),
      ),
      bus.on("suddenDeath", () =>
        this.show("SUDDEN DEATH", "danger", 2.2, "Everyone decays. Win fast."),
      ),
      bus.on("eliminated", () => {
        if (match.aliveCount === 2 && match.phase !== "finished")
          this.show("FINAL TWO", "warn", 1.8);
      }),
      bus.on("matchEnded", ({ winner }) =>
        this.show(
          match.winningTeam !== null
            ? `TEAM ${TEAM_NAMES[match.winningTeam].toUpperCase()} WINS!`
            : winner !== null
              ? `${roster.nameOf(winner)} WINS!`
              : "NOBODY WINS",
          "win",
          3.5,
          match.winningTeam !== null && winner !== null
            ? `${roster.nameOf(winner)} rolled last`
            : undefined,
        ),
      ),
    );
  }

  update(dt: number): void {
    if (this.timer <= 0) return;
    this.timer -= dt;
    if (this.timer <= 0) this.root.classList.remove("show");
  }
}
