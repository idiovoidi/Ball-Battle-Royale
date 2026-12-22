import { GameConfig } from "../config/GameConfig";
import { MODES, MODE_IDS, type ModeId } from "../config/Modes";
import { el, isEmbedded, setText, type GameActions } from "./dom";

const SPEEDS = [1, 2, 4];

/** Overlays that small screens open from the control bar. */
export type Panel = "menu" | "standings";

/**
 * Bottom-centre control bar for the spectator. Wide screens show it in one
 * row; small ones keep the essentials and move the rest into a menu.
 */
export class ControlsView {
  private root: HTMLElement;
  private readonly pause: HTMLButtonElement;
  private readonly speedButtons: HTMLButtonElement[];
  private readonly cameraIcon: HTMLElement;
  private readonly cameraLabel: HTMLElement;
  private readonly hide: HTMLButtonElement;
  private readonly panelButtons: Record<Panel, HTMLButtonElement>;
  private readonly mute: HTMLButtonElement;
  private readonly seed: HTMLElement;
  private seedValue = 0;
  private readonly countLabel: HTMLElement;
  private readonly modeSelect: HTMLSelectElement;

  constructor(
    parent: HTMLElement,
    actions: GameActions,
    initial: { ballCount: number; muted: boolean; mode: ModeId },
    onPanel: (panel: Panel | null) => void,
  ) {
    this.root = el("div", "controls panel", parent);

    this.pause = this.button("⏸", "Pause (Space)", () =>
      this.setPaused(actions.togglePause()),
    );
    this.speedButtons = SPEEDS.map((s, i) =>
      this.button(`${s}×`, `Speed ${s}× (${i + 1})`, () => {
        actions.setSpeed(s);
        this.setSpeed(s);
      }),
    );
    this.divider();
    const camera = this.button("", "Cycle camera (C)", () =>
      this.setCamera(actions.cycleCamera()),
    );
    this.cameraIcon = el("span", "", camera);
    this.cameraLabel = el("span", "control-label", camera);
    this.setCamera("director");
    this.panelButtons = {
      standings: this.button("🏆", "Standings", () => onPanel("standings")),
      menu: this.button("☰", "Menu", () => onPanel("menu")),
    };
    for (const button of Object.values(this.panelButtons)) {
      button.classList.add("control-panel-btn");
      button.setAttribute("aria-label", button.title);
      button.setAttribute("aria-expanded", "false");
    }

    const bar = this.root;
    this.root = el("div", "controls-more", bar);
    this.divider();

    const modeLabel = el("label", "control-mode", this.root);
    modeLabel.title = "Game mode (G cycles)";
    this.modeSelect = el("select", "", modeLabel);
    for (const id of MODE_IDS) {
      const option = el(
        "option",
        "",
        this.modeSelect,
        `${MODES[id].icon} ${MODES[id].label}`,
      );
      option.value = id;
      option.title = MODES[id].blurb;
    }
    this.modeSelect.value = initial.mode;
    this.modeSelect.addEventListener("change", () => {
      actions.setMode(this.modeSelect.value as ModeId);
      onPanel(null);
      this.modeSelect.blur();
    });
    this.modeSelect.addEventListener("keydown", (e) => e.stopPropagation());

    const count = el("label", "control-count", this.root);
    el("span", "", count, "Balls");
    const slider = el("input", "", count);
    slider.type = "range";
    slider.min = String(GameConfig.match.minBalls);
    slider.max = String(GameConfig.match.maxBalls);
    slider.value = String(initial.ballCount);
    this.countLabel = el(
      "span",
      "control-count-value",
      count,
      String(initial.ballCount),
    );
    slider.addEventListener("input", () => {
      this.countLabel.textContent = slider.value;
      actions.setBallCount(Number(slider.value));
    });

    this.button("🔄 New", "New match (N)", () => {
      actions.newMatch();
      onPanel(null);
    });
    this.button("⏮ Replay", "Replay this seed (R)", () => {
      actions.replay();
      onPanel(null);
    });
    this.divider();
    this.hide = this.button("🏷 Hide labels", "Hide UI (H)", () =>
      this.setLabelsHidden(actions.toggleHidden()),
    );
    this.hide.classList.add("control-hide");
    this.mute = this.button("🔊", "Mute (M)", () =>
      this.setMuted(actions.toggleMute()),
    );
    this.seed = el("button", "control-seed", this.root);
    this.seed.title = isEmbedded()
      ? "Copy this match's seed"
      : "Copy a link to this match";
    this.seed.addEventListener("click", (e) => {
      e.stopPropagation();
      this.copyLink();
      this.seed.blur();
    });

    el(
      "div",
      "control-tips",
      this.root,
      "Drag to look around, pinch to zoom, tap a ball to follow it.",
    );
    this.root = bar;

    this.setSpeed(1);
    this.setMuted(initial.muted);
  }

  private button(
    label: string,
    title: string,
    onClick: () => void,
  ): HTMLButtonElement {
    const b = el("button", "control-btn", this.root, label);
    b.title = title;
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      onClick();
      b.blur();
    });
    return b;
  }

  private divider(): void {
    el("span", "control-divider", this.root);
  }

  setPaused(paused: boolean): void {
    this.pause.textContent = paused ? "▶" : "⏸";
    this.pause.classList.toggle("active", paused);
  }

  setSpeed(speed: number): void {
    this.speedButtons.forEach((b, i) =>
      b.classList.toggle("active", SPEEDS[i] === speed),
    );
  }

  setCamera(mode: string): void {
    const labels: Record<string, [icon: string, label: string]> = {
      director: ["🎥", "Director"],
      overview: ["🗺", "Overview"],
      follow: ["🎯", "Follow"],
    };
    const [icon, label] = labels[mode] ?? ["🎥", mode];
    setText(this.cameraIcon, icon);
    setText(this.cameraLabel, ` ${label}`);
  }

  setPanel(open: Panel | null): void {
    for (const [panel, button] of Object.entries(this.panelButtons)) {
      button.classList.toggle("active", panel === open);
      button.setAttribute("aria-expanded", String(panel === open));
    }
  }

  setLabelsHidden(hidden: boolean): void {
    setText(this.hide, hidden ? "🏷 Show labels" : "🏷 Hide labels");
    this.hide.classList.toggle("active", hidden);
  }

  setMuted(muted: boolean): void {
    this.mute.textContent = muted ? "🔇" : "🔊";
  }

  setMode(mode: ModeId): void {
    this.modeSelect.value = mode;
  }

  setSeed(seed: number): void {
    this.seedValue = seed;
    this.seed.textContent = isEmbedded() ? `seed ${seed}` : `seed ${seed} 🔗`;
  }

  private copyLink(): void {
    const seed = this.seedValue;
    const done = (text: string) => {
      this.seed.textContent = text;
      window.setTimeout(() => {
        if (this.seedValue === seed) this.setSeed(seed);
      }, 1400);
    };
    const embedded = isEmbedded();
    const text = embedded ? String(seed) : window.location.href;
    if (!navigator.clipboard) return done("copy failed");
    navigator.clipboard.writeText(text).then(
      () => done(embedded ? "seed copied ✓" : "link copied ✓"),
      () => done("copy failed"),
    );
  }
}
