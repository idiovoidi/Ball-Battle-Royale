import type { ModeId } from "../config/Modes";
import type { MatchSession } from "../app/MatchSession";
import type { Entity } from "../core/World";
import type { FeelingReader } from "../feelings/Feeling";
import type { Projector } from "../render/Projector";
import { BannerView } from "./BannerView";
import { ControlsView, type Panel } from "./ControlsView";
import { el, type GameActions, type MatchView } from "./dom";
import { FocusCard } from "./FocusCard";
import { HudView } from "./HudView";
import { KillFeedView } from "./KillFeedView";
import { NameplateLayer } from "./NameplateLayer";
import { ResultsView } from "./ResultsView";
import { StandingsView } from "./StandingsView";

/** Composes every overlay view and rebinds them for each match. */
export class UiLayer {
  readonly root: HTMLElement;
  readonly controls: ControlsView;
  readonly results: ResultsView;
  readonly banner: BannerView;
  private readonly standings: StandingsView;
  private readonly focus: FocusCard;
  private readonly views: MatchView[];

  constructor(
    host: HTMLElement,
    projector: Projector,
    actions: GameActions,
    initial: { ballCount: number; muted: boolean; mode: ModeId },
  ) {
    this.root = el("div", "ui", host);
    const nameplates = new NameplateLayer(this.root, projector);
    const hud = new HudView(this.root);
    this.standings = new StandingsView(this.root, actions, () =>
      this.closePanels(),
    );
    const feed = new KillFeedView(this.root);
    this.focus = new FocusCard(this.root, actions);
    this.banner = new BannerView(this.root);
    this.results = new ResultsView(this.root, actions);
    this.controls = new ControlsView(this.root, actions, initial, (panel) =>
      panel ? this.togglePanel(panel) : this.closePanels(),
    );
    el(
      "div",
      "help",
      this.root,
      "Drag to orbit · Wheel to zoom · Click a ball to follow · Space pause · 1/2/3 speed · C camera · G mode · N new · R replay · M mute · H hide UI",
    );
    this.views = [
      nameplates,
      hud,
      this.standings,
      feed,
      this.focus,
      this.banner,
      this.results,
    ];
  }

  bind(session: MatchSession, feelings: FeelingReader): void {
    this.views.forEach((v) => v.bind(session, feelings));
    this.controls.setSeed(session.match.seed);
    this.controls.setMode(session.mode);
  }

  /** Small screens show the menu and the standings one at a time, on demand. */
  private togglePanel(panel: Panel): void {
    const open = this.root.dataset.panel === panel ? null : panel;
    if (open) this.root.dataset.panel = open;
    else delete this.root.dataset.panel;
    this.controls.setPanel(open);
  }

  closePanels(): void {
    delete this.root.dataset.panel;
    this.controls.setPanel(null);
  }

  setFollowed(entity: Entity | null): void {
    this.standings.setFollowed(entity);
    this.focus.setEntity(entity);
  }

  toggleHidden(): boolean {
    return this.root.classList.toggle("minimal");
  }

  update(dt: number): void {
    this.views.forEach((v) => v.update(dt));
  }
}
