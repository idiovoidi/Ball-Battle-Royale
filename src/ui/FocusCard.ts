import type { MatchSession } from "../app/MatchSession";
import { ARCHETYPES, TRAIT_KEYS } from "../config/Archetypes";
import type { Entity } from "../core/World";
import type { FeelingReader } from "../feelings/Feeling";
import { el, setText, type GameActions, type MatchView } from "./dom";

/** Detail card for the followed ball: personality, current plan, status. */
export class FocusCard implements MatchView {
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly archetype: HTMLElement;
  private readonly intent: HTMLElement;
  private readonly stats: HTMLElement;
  private readonly chips: HTMLElement;
  private readonly traits: HTMLElement;
  private readonly traitFills = new Map<string, HTMLElement>();
  private session: MatchSession | null = null;
  private feelings: FeelingReader | null = null;
  private entity: Entity | null = null;

  constructor(parent: HTMLElement, actions: GameActions) {
    this.root = el("div", "focus panel hidden", parent);
    const close = el("button", "focus-close", this.root, "✕");
    close.title = "Stop following (Esc)";
    close.setAttribute("aria-label", "Stop following");
    close.addEventListener("click", () => {
      actions.follow(null);
      close.blur();
    });
    this.title = el("div", "focus-title", this.root);
    this.archetype = el("div", "focus-archetype", this.root);
    this.intent = el("div", "focus-intent", this.root);
    this.stats = el("div", "focus-stats", this.root);
    this.chips = el("div", "focus-chips", this.root);
    this.traits = el("div", "focus-traits", this.root);
    for (const key of TRAIT_KEYS) {
      const row = el("div", "trait-row", this.traits);
      el("span", "trait-name", row, key);
      this.traitFills.set(
        key,
        el("div", "bar-fill", el("div", "bar trait-bar", row)),
      );
    }
    el(
      "div",
      "focus-hint",
      this.root,
      "Click another ball or press Esc to stop following",
    );
    // Publish the card's height so the standings list can stop above it.
    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(() =>
        parent.style.setProperty("--focus-h", `${this.root.offsetHeight}px`),
      ).observe(this.root);
    }
  }

  bind(session: MatchSession, feelings: FeelingReader): void {
    this.session = session;
    this.feelings = feelings;
    this.setEntity(null);
  }

  setEntity(entity: Entity | null): void {
    this.entity = entity;
    this.root.classList.toggle("hidden", entity === null);
    const entry = this.session?.roster.get(entity);
    if (!entry) return;
    const arch = ARCHETYPES[entry.archetype];
    setText(this.title, entry.name);
    this.title.style.color = entry.css;
    setText(this.archetype, `${arch.icon} ${arch.label}: ${arch.blurb}`);
    for (const key of TRAIT_KEYS) {
      const fill = this.traitFills.get(key)!;
      fill.style.width = `${entry.traits[key] * 100}%`;
      fill.style.background = entry.css;
    }
  }

  update(): void {
    const session = this.session;
    if (!session || this.entity === null) return;
    const entry = session.roster.get(this.entity);
    if (!entry) return;
    const { world, roster } = session;
    const e = this.entity;

    const feeling = this.feelings?.of(e);
    setText(
      this.intent,
      feeling?.thought
        ? `${feeling.emote ?? "💭"} ${feeling.thought}`
        : `${entry.intent.icon} ${entry.intent.text}`,
    );
    setText(
      this.stats,
      entry.alive
        ? `HP ${Math.ceil(entry.hp)}/${entry.maxHp} · ${entry.kills} kills · ${Math.round(entry.damageDealt)} dmg dealt`
        : `Eliminated #${entry.placement} by ${entry.killedBy !== null ? roster.nameOf(entry.killedBy) : "the void"}`,
    );

    const chips: string[] = [];
    const status = world.get(e, "status");
    const abilities = world.get(e, "abilities");
    if (status) {
      if (status.shield > 0)
        chips.push(`🔰 Shield ${Math.ceil(status.shield)}`);
      if (status.spikes > 0) chips.push(`🦔 Spikes ×${status.spikes}`);
      if (status.heavy > 0) chips.push(`🏋️ Heavy ${status.heavy.toFixed(1)}s`);
      if (status.haste > 0) chips.push(`⚡ Haste ${status.haste.toFixed(1)}s`);
      if (status.rage) chips.push("😡 Rage");
      if (status.growth > 0) chips.push(`⬆ Growth ×${status.growth}`);
      if (status.stun > 0) chips.push("💫 Stunned");
    }
    if (abilities) {
      if (abilities.dash.phase !== "ready") chips.push("💨 Dashing");
      else if (abilities.dash.cooldown <= 0) chips.push("💨 Dash ready");
      if (abilities.brace.active) chips.push("🛡 Bracing");
    }
    if (entry.grudge !== null)
      chips.push(`😤 Grudge: ${roster.nameOf(entry.grudge)}`);
    const text = chips.join("|");
    if (this.chips.dataset.text !== text) {
      this.chips.dataset.text = text;
      this.chips.replaceChildren(
        ...chips.map((c) => el("span", "chip", undefined, c)),
      );
    }
  }
}
