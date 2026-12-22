import type { MatchSession } from "../app/MatchSession";
import type { StrikeTag } from "../components";
import type { Entity } from "../core/World";
import type { FeelingReader } from "../feelings/Feeling";
import type { Projector } from "../render/Projector";
import { el, setText, Subscriptions, type MatchView } from "./dom";

interface Plate {
  root: HTMLElement;
  intent: HTMLElement;
  name: HTMLElement;
  hp: HTMLElement;
  hpLag: HTMLElement;
  stamina: HTMLElement;
  lagRatio: number;
}

interface Floater {
  node: HTMLElement;
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
  drift: number;
}

/** Combat text on screen at once; the oldest goes first past this. */
const MAX_FLOATERS = 22;
/** Past this many, small hit numbers are skipped so big moments stay readable. */
const BUSY_FLOATERS = 12;

const TAG_LABELS: Partial<Record<StrikeTag, string>> = {
  backstab: "BACKSTAB",
  blocked: "BLOCKED",
  spikes: "SPIKED",
  dash: "",
};

/** HTML nameplates and floating combat text anchored to world positions. */
export class NameplateLayer implements MatchView {
  private readonly root: HTMLElement;
  private readonly plates = new Map<Entity, Plate>();
  private readonly floaters: Floater[] = [];
  private readonly subs = new Subscriptions();
  private session: MatchSession | null = null;
  private feelings: FeelingReader | null = null;

  constructor(
    parent: HTMLElement,
    private readonly projector: Projector,
  ) {
    this.root = el("div", "nameplates", parent);
  }

  bind(session: MatchSession, feelings: FeelingReader): void {
    this.feelings = feelings;
    this.subs.clear();
    this.plates.forEach((p) => p.root.remove());
    this.plates.clear();
    this.floaters.forEach((f) => f.node.remove());
    this.floaters.length = 0;
    this.session = session;

    for (const e of session.world.query("identity")) this.createPlate(e);

    const { bus } = session;
    this.subs.add(
      bus.on("damaged", ({ amount, absorbed, tags, pos }) => {
        if (tags.includes("decay")) return;
        if (amount >= 4) {
          this.float(
            pos.x,
            pos.z,
            `${Math.round(amount)}`,
            amount >= 18 ? "dmg big" : "dmg",
            1.6,
          );
        } else if (absorbed > 0) {
          this.float(pos.x, pos.z, "🔰", "dmg absorbed", 1.4);
        }
        const special = tags.find((t) => TAG_LABELS[t]);
        const notable = special === "blocked" || amount >= 8;
        if (special && notable)
          this.float(
            pos.x,
            pos.z,
            TAG_LABELS[special]!,
            `tag tag-${special}`,
            2.4,
          );
      }),
      bus.on("eliminated", ({ victim, cause, pos }) => {
        this.plates.get(victim)?.root.remove();
        this.plates.delete(victim);
        const label = {
          knockout: "POP!",
          ringout: "RING OUT!",
          decay: "FADED",
        }[cause];
        this.float(pos.x, pos.z, label, `tag tag-${cause}`, 1.5, 1.6);
      }),
      bus.on("pickupCollected", ({ kind, pos }) =>
        this.float(
          pos.x,
          pos.z,
          `+${kind.toUpperCase()}`,
          "tag tag-pickup",
          1.8,
        ),
      ),
    );
  }

  private createPlate(entity: Entity): void {
    const id = this.session!.world.require(entity, "identity");
    const root = el("div", "plate", this.root);
    const head = el("div", "plate-head", root);
    const intent = el("span", "plate-intent", head);
    const name = el("span", "plate-name", head, id.name);
    name.style.color = id.css;
    const bars = el("div", "plate-bars", root);
    const hpBar = el("div", "bar plate-hp", bars);
    const hpLag = el("div", "bar-lag", hpBar);
    const hp = el("div", "bar-fill", hpBar);
    const stamina = el("div", "bar-fill", el("div", "bar plate-stamina", bars));
    this.plates.set(entity, {
      root,
      intent,
      name,
      hp,
      hpLag,
      stamina,
      lagRatio: 1,
    });
  }

  private float(
    x: number,
    z: number,
    text: string,
    cls: string,
    height: number,
    scale = 1,
  ): void {
    if (cls === "dmg" && this.floaters.length >= BUSY_FLOATERS) return;
    while (this.floaters.length >= MAX_FLOATERS)
      this.floaters.shift()!.node.remove();
    const node = el("div", `floater ${cls}`, this.root, text);
    node.style.setProperty("--s", String(scale));
    this.floaters.push({
      node,
      x,
      y: height,
      z,
      age: 0,
      life: 1.1,
      drift: (Math.random() - 0.5) * 30,
    });
  }

  /** Nearer plates keep their names; farther overlapping ones show bars only. */
  private declutter(
    placed: { plate: Plate; x: number; y: number; depth: number }[],
  ): void {
    placed.sort((a, b) => a.depth - b.depth);
    const shown: { x: number; y: number }[] = [];
    for (const item of placed) {
      const overlaps = shown.some(
        (s) => Math.abs(s.x - item.x) < 62 && Math.abs(s.y - item.y) < 22,
      );
      item.plate.name.style.display = overlaps ? "none" : "";
      if (!overlaps) shown.push(item);
    }
  }

  update(dt: number): void {
    const session = this.session;
    if (!session) return;
    const { world } = session;
    const placed: { plate: Plate; x: number; y: number; depth: number }[] = [];

    for (const [e, plate] of this.plates) {
      const t = world.get(e, "transform");
      const body = world.get(e, "body");
      if (!t || !body || world.has(e, "falling")) {
        plate.root.style.display = "none";
        continue;
      }
      const p = this.projector.project(
        t.pos.x,
        Math.max(0, t.y) + body.radius * 2 + 0.25,
        t.pos.z,
      );
      if (!p.visible) {
        plate.root.style.display = "none";
        continue;
      }
      plate.root.style.display = "";
      plate.root.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
      plate.root.style.zIndex = String(Math.round((1 - p.depth) * 10000));
      placed.push({ plate, x: p.x, y: p.y, depth: p.depth });

      const health = world.get(e, "health");
      const stamina = world.get(e, "stamina");
      const brain = world.get(e, "brain");
      const ratio = health ? Math.max(0, health.hp / health.max) : 1;
      plate.lagRatio =
        ratio > plate.lagRatio
          ? ratio
          : plate.lagRatio + (ratio - plate.lagRatio) * Math.min(1, dt * 3);
      plate.hp.style.width = `${ratio * 100}%`;
      plate.hpLag.style.width = `${plate.lagRatio * 100}%`;
      plate.hp.classList.toggle("low", ratio < 0.3);
      if (stamina)
        plate.stamina.style.width = `${(stamina.value / stamina.max) * 100}%`;
      if (brain) {
        // A feeling takes over the plan icon while it lasts, and pops.
        const emote = this.feelings?.of(e)?.emote ?? null;
        setText(plate.intent, emote ?? brain.intent.icon);
        plate.intent.classList.toggle("emote", emote !== null);
        plate.intent.title = brain.intent.text;
      }
    }

    this.declutter(placed);

    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.age += dt;
      const t = f.age / f.life;
      if (t >= 1) {
        f.node.remove();
        this.floaters.splice(i, 1);
        continue;
      }
      const p = this.projector.project(f.x, f.y + t * 1.2, f.z);
      f.node.style.display = p.visible ? "" : "none";
      const pop =
        t < 0.15
          ? 0.6 + (t / 0.15) * 0.6
          : 1.2 - Math.min(0.2, (t - 0.15) * 0.6);
      f.node.style.transform = `translate(${(p.x + f.drift * t).toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%) scale(calc(${pop.toFixed(3)} * var(--s)))`;
      f.node.style.opacity = String(t > 0.7 ? (1 - t) / 0.3 : 1);
    }
  }
}
