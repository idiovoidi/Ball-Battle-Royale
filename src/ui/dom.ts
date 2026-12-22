import type { MatchSession } from "../app/MatchSession";
import type { FeelingReader } from "../feelings/Feeling";
import type { ModeId } from "../config/Modes";
import type { Entity } from "../core/World";

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  parent?: HTMLElement,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  parent?.appendChild(node);
  return node;
}

/** Sets textContent only when it changed, avoiding layout churn every frame. */
export function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

/** True inside another page's frame, where our address can't be shared. */
export function isEmbedded(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Collects bus unsubscribe callbacks so views can rebind per match. */
export class Subscriptions {
  private readonly list: (() => void)[] = [];

  add(...unsubscribers: (() => void)[]): void {
    this.list.push(...unsubscribers);
  }

  clear(): void {
    this.list.forEach((u) => u());
    this.list.length = 0;
  }
}

/** A UI element that rebinds to each new match. */
export interface MatchView {
  bind(session: MatchSession, feelings: FeelingReader): void;
  update(dt: number): void;
}

/** Actions the UI may trigger; implemented by the Game. */
export interface GameActions {
  togglePause(): boolean;
  setSpeed(speed: number): void;
  cycleCamera(): string;
  newMatch(): void;
  replay(): void;
  setBallCount(count: number): void;
  /** Switches mode and starts a fresh match in it. */
  setMode(mode: ModeId): void;
  toggleMute(): boolean;
  /** Hides everything but the essentials; returns true while hidden. */
  toggleHidden(): boolean;
  follow(entity: Entity | null): void;
}
