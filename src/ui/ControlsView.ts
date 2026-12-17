import { GameConfig } from "../config/GameConfig";
import { MODES, MODE_IDS, type ModeId } from "../config/Modes";
import { el, type GameActions } from "./dom";

const SPEEDS = [1, 2, 4];

/** Bottom-centre control bar for the spectator. */
export class ControlsView {
  private readonly root: HTMLElement;
  private readonly pause: HTMLButtonElement;
  private readonly speedButtons: HTMLButtonElement[];
  private readonly camera: HTMLButtonElement;
  private readonly mute: HTMLButtonElement;
  private readonly seed: HTMLElement;
  private seedValue = 0;
  private readonly countLabel: HTMLElement;
  private readonly modeSelect: HTMLSelectElement;

  constructor(
    parent: HTMLElement,
    actions: GameActions,
    initial: { ballCount: number; muted: boolean; mode: ModeId },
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
    this.camera = this.button("🎥 Director", "Cycle camera (C)", () =>
      this.setCamera(actions.cycleCamera()),
    );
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

    this.button("🔄 New", "New match (N)", () => actions.newMatch());
    this.button("⏮ Replay", "Replay this seed (R)", () => actions.replay());
    this.divider();
    this.mute = this.button("🔊", "Mute (M)", () =>
      this.setMuted(actions.toggleMute()),
    );
    this.seed = el("button", "control-seed", this.root);
    this.seed.title = "Copy a link to this match";
    this.seed.addEventListener("click", (e) => {
      e.stopPropagation();
      this.copyLink();
      this.seed.blur();
    });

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
    const labels: Record<string, string> = {
      director: "🎥 Director",
      overview: "🗺 Overview",
      follow: "🎯 Follow",
    };
    this.camera.textContent = labels[mode] ?? mode;
  }

  setMuted(muted: boolean): void {
    this.mute.textContent = muted ? "🔇" : "🔊";
  }

  setMode(mode: ModeId): void {
    this.modeSelect.value = mode;
  }

  setSeed(seed: number): void {
    this.seedValue = seed;
    this.seed.textContent = `seed ${seed} 🔗`;
  }

  private copyLink(): void {
    const seed = this.seedValue;
    const done = (text: string) => {
      this.seed.textContent = text;
      window.setTimeout(() => {
        if (this.seedValue === seed) this.setSeed(seed);
      }, 1400);
    };
    const url = window.location.href;
    if (!navigator.clipboard) return done("copy failed");
    navigator.clipboard.writeText(url).then(
      () => done("link copied ✓"),
      () => done("copy failed"),
    );
  }
}
