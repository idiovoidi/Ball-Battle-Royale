import * as BABYLON from "../render/babylon";
import { AudioSystem } from "../audio/AudioSystem";
import { HEAVY_IMPACT } from "../config/Feel";
import { GameConfig } from "../config/GameConfig";
import {
  DEFAULT_MODE,
  MODE_IDS,
  parseMode,
  type ModeId,
} from "../config/Modes";
import { Random } from "../core/Random";
import type { Entity } from "../core/World";
import { CameraDirector } from "../render/CameraDirector";
import { Environment } from "../render/Environment";
import { Projector } from "../render/Projector";
import { isTouchDevice, ResolutionGovernor } from "../render/Quality";
import { isEmbedded, type GameActions } from "../ui/dom";
import { UiLayer } from "../ui/UiLayer";
import { attempt, bound, guarded } from "../utils/Decorators";
import { MatchSession } from "./MatchSession";
import { MatchViews } from "./MatchViews";

const BALL_COUNT_KEY = "bbr.ballCount";
const MODE_KEY = "bbr.mode";
const MAX_FRAME = 0.1;
/** Real seconds the action freezes on a knockout / a heavy hit. */
const HIT_STOP_KO = 0.09;
const HIT_STOP_HEAVY = 0.045;
/** Pixels a press may wander and still count as a click / a tap. */
const CLICK_SLOP = 6;
const TAP_SLOP = 14;
/** A tap this close to a ball (CSS pixels) picks it. */
const TAP_REACH = 40;
/** Keys that should fire once per press, not on key repeat. */
const NO_REPEAT = new Set([" ", "c", "n", "r", "m", "h", "g"]);

/** Reads a shared `?seed=` from the page address, if any. */
function seedFromUrl(): number | null {
  return attempt(
    "Game.seedFromUrl",
    () => {
      const raw = new URLSearchParams(window.location.search).get("seed");
      if (raw === null || !/^\d+$/.test(raw.trim())) return null;
      const seed = Number(raw);
      return Number.isSafeInteger(seed) ? seed : null;
    },
    null,
  );
}

/** Reads a shared `?mode=` from the page address, if any. */
function modeFromUrl(): ModeId | null {
  return attempt(
    "Game.modeFromUrl",
    () => parseMode(new URLSearchParams(window.location.search).get("mode")),
    null,
  );
}

/** Keeps the address bar on the current seed and mode so it can be shared. */
function writeMatchToUrl(seed: number, mode: ModeId): void {
  if (isEmbedded()) return;
  attempt(
    "Game.writeMatchToUrl",
    () => {
      const url = new URL(window.location.href);
      url.searchParams.set("seed", String(seed));
      if (mode === DEFAULT_MODE) url.searchParams.delete("mode");
      else url.searchParams.set("mode", mode);
      window.history.replaceState(null, "", url);
    },
    undefined,
  );
}

/**
 * Top-level orchestrator: owns the engine, persistent presentation, and the
 * current match. Implements the UI's action interface.
 */
export class Game implements GameActions {
  private readonly engine: BABYLON.Engine;
  private readonly env: Environment;
  private readonly camera: CameraDirector;
  private readonly audio = new AudioSystem();
  private readonly ui: UiLayer;
  private readonly projector: Projector;
  /** Set on phones and tablets only. */
  private readonly resolution: ResolutionGovernor | null;
  private session!: MatchSession;
  private views!: MatchViews;
  private speed = 1;
  private paused = false;
  private slowMo = 0;
  private hitStop = 0;
  private autoRestartIn = -1;
  private ballCount: number;
  private mode: ModeId;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.engine = new BABYLON.Engine(
      canvas,
      true,
      { stencil: true, preserveDrawingBuffer: false },
      true,
    );
    const touch = isTouchDevice();
    this.resolution = touch
      ? new ResolutionGovernor(window.devicePixelRatio || 1)
      : null;
    this.applyResolution();
    this.env = new Environment(this.engine, canvas, touch);
    this.camera = new CameraDirector(this.env);
    this.ballCount = attempt(
      "Game.loadBallCount",
      () =>
        Number(localStorage.getItem(BALL_COUNT_KEY)) ||
        GameConfig.match.defaultBallCount,
      GameConfig.match.defaultBallCount,
    );

    this.mode =
      modeFromUrl() ??
      attempt(
        "Game.loadMode",
        () => parseMode(localStorage.getItem(MODE_KEY)),
        null,
      ) ??
      DEFAULT_MODE;

    this.projector = new Projector(this.env.scene, this.env.camera, canvas);
    this.ui = new UiLayer(document.body, this.projector, this, {
      ballCount: this.ballCount,
      muted: this.audio.muted,
      mode: this.mode,
    });
    this.camera.onFollowChanged = (entity) => {
      if (this.views) this.views.feelings.watched = entity;
      this.ui.setFollowed(entity);
      this.ui.controls.setCamera(this.camera.mode);
    };

    this.installInput();
    this.startMatch(seedFromUrl() ?? Random.randomSeed());

    window.addEventListener("resize", () => this.engine.resize());
    // Rotating a phone or opening the page in a panel can resize the canvas
    // without a window resize.
    if (typeof ResizeObserver !== "undefined")
      new ResizeObserver(() => this.engine.resize()).observe(canvas);
    this.engine.runRenderLoop(this.frame);
  }

  private applyResolution(): void {
    if (this.resolution)
      this.engine.setHardwareScalingLevel(1 / this.resolution.ratio);
  }

  private startMatch(seed: number): void {
    this.views?.dispose();
    this.session?.dispose();
    this.camera.detach();
    this.audio.detach();

    this.session = new MatchSession({
      ballCount: this.ballCount,
      seed,
      mode: this.mode,
    });
    this.views = new MatchViews(this.env, this.session);
    this.camera.attach(this.session);
    this.audio.attach(this.session);
    this.ui.bind(this.session, this.views.feelings);
    this.slowMo = 0;
    this.hitStop = 0;
    this.autoRestartIn = -1;
    writeMatchToUrl(seed, this.mode);

    this.session.bus.on("eliminated", ({ cause }) => {
      if (this.session.match.aliveCount <= 1) this.slowMo = 1.6;
      else if (cause === "knockout") this.freeze(HIT_STOP_KO);
    });
    this.session.bus.on("impact", ({ strength }) => {
      if (strength >= HEAVY_IMPACT) this.freeze(HIT_STOP_HEAVY);
    });
    this.session.bus.on(
      "matchEnded",
      () => (this.autoRestartIn = this.session.config.match.autoRestartDelay),
    );
  }

  @bound
  @guarded()
  private frame(): void {
    const elapsed = this.engine.getDeltaTime() / 1000;
    if (this.resolution?.sample(elapsed)) this.applyResolution();
    const realDt = Math.min(MAX_FRAME, elapsed);
    let simDt = this.paused ? 0 : realDt * this.speed;
    if (this.hitStop > 0) {
      this.hitStop -= realDt;
      simDt *= 0.05;
    } else if (this.slowMo > 0) {
      this.slowMo -= realDt;
      simDt *= 0.3;
    }

    this.session.advance(simDt);
    this.audio.update();
    this.views.update(simDt);
    this.env.update(realDt);
    this.camera.update(realDt);
    this.ui.update(realDt);

    if (this.autoRestartIn > 0 && !this.paused) {
      this.autoRestartIn -= realDt;
      this.ui.results.setAutoNext(this.autoRestartIn);
      if (this.autoRestartIn <= 0) this.newMatch();
    }

    this.env.scene.render();
  }

  private installInput(): void {
    let press: { id: number; x: number; y: number } | null = null;
    this.canvas.addEventListener("pointerdown", (e) => {
      // A second finger turns the gesture into a pinch, not a tap.
      press = e.isPrimary
        ? { id: e.pointerId, x: e.clientX, y: e.clientY }
        : null;
      this.ui.closePanels();
    });
    this.canvas.addEventListener("pointercancel", () => (press = null));
    this.canvas.addEventListener("pointerup", (e) => {
      const start = press;
      press = null;
      if (!start || start.id !== e.pointerId || e.button !== 0) return;
      const mouse = e.pointerType === "mouse";
      const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      if (moved > (mouse ? CLICK_SLOP : TAP_SLOP)) return;
      const pick = this.env.scene.pick(
        e.offsetX,
        e.offsetY,
        (m) => m.isPickable,
      );
      const entity =
        this.views.entityFromMesh(pick?.pickedMesh) ??
        (mouse ? null : this.ballNear(e.offsetX, e.offsetY));
      if (entity !== null) {
        this.follow(entity);
        this.views.feelings.poke(entity);
      }
    });

    window.addEventListener("keydown", (e) => {
      if (e.target instanceof HTMLInputElement) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (e.repeat && NO_REPEAT.has(key)) {
        e.preventDefault();
        return;
      }
      const handlers: Record<string, () => void> = {
        " ": () => this.ui.controls.setPaused(this.togglePause()),
        "1": () => this.setSpeedFromKey(1),
        "2": () => this.setSpeedFromKey(2),
        "3": () => this.setSpeedFromKey(4),
        c: () => this.ui.controls.setCamera(this.cycleCamera()),
        n: () => this.newMatch(),
        r: () => this.replay(),
        m: () => this.ui.controls.setMuted(this.toggleMute()),
        h: () => this.ui.controls.setLabelsHidden(this.toggleHidden()),
        g: () => this.cycleMode(),
        Escape: () => this.follow(null),
      };
      const handler = handlers[key];
      if (handler) {
        e.preventDefault();
        handler();
      }
    });
  }

  /** The living ball nearest a tap, if one is within a fingertip of it. */
  private ballNear(x: number, y: number): Entity | null {
    const { world } = this.session;
    let best: Entity | null = null;
    let bestDistance = TAP_REACH;
    for (const e of world.query("transform", "body", "identity")) {
      if (world.has(e, "falling")) continue;
      const t = world.require(e, "transform");
      const { radius } = world.require(e, "body");
      const p = this.projector.project(t.pos.x, t.y + radius, t.pos.z);
      const distance = Math.hypot(p.x - x, p.y - y);
      if (p.visible && distance < bestDistance) {
        best = e;
        bestDistance = distance;
      }
    }
    return best;
  }

  /** Brief hit-stop for impact feel; presentation only, never changes results. */
  private freeze(seconds: number): void {
    if (this.speed > 2) seconds *= 0.5;
    this.hitStop = Math.max(this.hitStop, seconds);
  }

  private setSpeedFromKey(speed: number): void {
    this.setSpeed(speed);
    this.ui.controls.setSpeed(speed);
  }

  togglePause(): boolean {
    this.paused = !this.paused;
    return this.paused;
  }

  setSpeed(speed: number): void {
    this.speed = speed;
  }

  cycleCamera(): string {
    return this.camera.cycleMode();
  }

  newMatch(): void {
    this.startMatch(Random.randomSeed());
  }

  replay(): void {
    this.startMatch(this.session.match.seed);
  }

  setBallCount(count: number): void {
    this.ballCount = count;
    attempt(
      "Game.saveBallCount",
      () => localStorage.setItem(BALL_COUNT_KEY, String(count)),
      undefined,
    );
  }

  setMode(mode: ModeId): void {
    this.mode = mode;
    attempt(
      "Game.saveMode",
      () => localStorage.setItem(MODE_KEY, mode),
      undefined,
    );
    this.newMatch();
  }

  private cycleMode(): void {
    const next = MODE_IDS[(MODE_IDS.indexOf(this.mode) + 1) % MODE_IDS.length];
    this.setMode(next);
  }

  toggleMute(): boolean {
    return this.audio.toggleMute();
  }

  toggleHidden(): boolean {
    return this.ui.toggleHidden();
  }

  follow(entity: Entity | null): void {
    this.camera.setFollow(entity);
  }
}
