import * as BABYLON from "./babylon";
import type { MatchSession } from "../app/MatchSession";
import { clamp, lerpNum } from "../core/Vec2";
import type { Entity } from "../core/World";
import type { Environment } from "./Environment";
import { framingFor } from "./Quality";

export type CameraMode = "director" | "overview" | "follow";

interface Hotspot {
  x: number;
  z: number;
  weight: number;
}

const MODES: CameraMode[] = ["director", "overview", "follow"];

/**
 * Automated spectator camera. Director mode frames the living balls and
 * leans toward recent action; follow mode tracks one ball (and hands over to
 * its killer when it dies); the winner gets a close-up at the end.
 */
export class CameraDirector {
  mode: CameraMode = "director";
  followed: Entity | null = null;
  private session: MatchSession | null = null;
  private readonly unsubscribers: (() => void)[] = [];
  private readonly hotspots: Hotspot[] = [];
  private readonly baseTarget = BABYLON.Vector3.Zero();
  private trauma = 0;
  /** Short zoom-in kick on knockouts, 0..1. */
  private punch = 0;
  private zoom = 1;
  private lastUserInput = -Infinity;
  private time = 0;
  onFollowChanged: (entity: Entity | null) => void = () => {};

  constructor(private readonly env: Environment) {
    const canvas = env.canvas;
    this.installPointers(canvas);
    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.zoom = clamp(this.zoom * (1 + Math.sign(e.deltaY) * 0.1), 0.45, 2);
      },
      { passive: false },
    );
  }

  /** Dragging holds off the auto-orbit; two fingers pinch the zoom. */
  private installPointers(canvas: HTMLCanvasElement): void {
    const down = new Map<number, { x: number; y: number }>();
    let spread = 0;
    const measure = (): number => {
      const [a, b] = [...down.values()];
      return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    canvas.addEventListener("pointerdown", (e) => {
      this.lastUserInput = this.time;
      down.set(e.pointerId, { x: e.clientX, y: e.clientY });
      spread = measure();
    });
    canvas.addEventListener("pointermove", (e) => {
      const point = down.get(e.pointerId);
      if (!point) return;
      this.lastUserInput = this.time;
      point.x = e.clientX;
      point.y = e.clientY;
      if (down.size !== 2) return;
      const next = measure();
      if (spread > 0 && next > 0)
        this.zoom = clamp((this.zoom * spread) / next, 0.45, 2);
      spread = next;
    });
    const release = (e: PointerEvent) => {
      down.delete(e.pointerId);
      spread = measure();
    };
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
  }

  attach(session: MatchSession): void {
    this.detach();
    this.session = session;
    this.hotspots.length = 0;
    this.trauma = 0;
    this.punch = 0;
    this.setFollow(null);
    const { bus } = session;
    this.unsubscribers.push(
      bus.on("impact", ({ point, strength }) => {
        this.trauma = Math.min(1, this.trauma + Math.max(0, strength - 4) / 30);
        this.hotspots.push({
          x: point.x,
          z: point.z,
          weight: Math.min(3, strength / 4),
        });
      }),
      bus.on("eliminated", ({ victim, killer, pos }) => {
        this.trauma = Math.min(1, this.trauma + 0.45);
        this.punch = Math.min(1, this.punch + 0.6);
        this.hotspots.push({ x: pos.x, z: pos.z, weight: 4 });
        if (this.followed === victim) {
          const next =
            killer !== null && session.world.isAlive(killer) ? killer : null;
          this.setFollow(next);
        }
      }),
      bus.on(
        "segmentCollapsed",
        () => (this.trauma = Math.min(1, this.trauma + 0.05)),
      ),
    );
  }

  detach(): void {
    this.unsubscribers.forEach((u) => u());
    this.unsubscribers.length = 0;
    this.session = null;
  }

  setFollow(entity: Entity | null): void {
    this.followed = entity;
    if (entity !== null) this.mode = "follow";
    else if (this.mode === "follow") this.mode = "director";
    this.onFollowChanged(entity);
  }

  cycleMode(): CameraMode {
    const next = MODES[(MODES.indexOf(this.mode) + 1) % MODES.length];
    if (next === "follow") {
      const leader =
        this.session?.match.killLeader ??
        this.session?.roster.standings()[0]?.entity ??
        null;
      this.setFollow(leader);
      if (leader === null) this.mode = "director";
    } else {
      this.mode = next;
      this.followed = null;
      this.onFollowChanged(null);
    }
    return this.mode;
  }

  update(dt: number): void {
    this.time += dt;
    const session = this.session;
    const camera = this.env.camera;
    if (!session) return;
    const { world, match, arena } = session;

    for (let i = this.hotspots.length - 1; i >= 0; i--) {
      this.hotspots[i].weight -= dt * 1.5;
      if (this.hotspots[i].weight <= 0) this.hotspots.splice(i, 1);
    }

    let target = new BABYLON.Vector3(0, 0, 0);
    let radius = arena.solidRadius() * 2.1 + 8;
    let orbitSpeed = 0.035;

    const winnerPos =
      match.phase === "finished" && match.winner !== null
        ? world.get(match.winner, "transform")
        : undefined;
    const followPos =
      this.followed !== null
        ? world.get(this.followed, "transform")
        : undefined;

    if (winnerPos) {
      target = new BABYLON.Vector3(winnerPos.pos.x, 1, winnerPos.pos.z);
      radius = 9;
      orbitSpeed = 0.25;
    } else if (this.mode === "follow" && followPos) {
      target = new BABYLON.Vector3(
        followPos.pos.x,
        Math.max(0, followPos.y) * 0.5,
        followPos.pos.z,
      );
      radius = 12;
    } else if (this.mode === "director") {
      const balls = world
        .query("transform", "identity")
        .filter((e) => !world.has(e, "falling"));
      if (balls.length > 0) {
        let sx = 0;
        let sz = 0;
        let w = 0;
        for (const e of balls) {
          const p = world.require(e, "transform").pos;
          sx += p.x;
          sz += p.z;
          w += 1;
        }
        for (const h of this.hotspots) {
          sx += h.x * h.weight;
          sz += h.z * h.weight;
          w += h.weight;
        }
        const cx = sx / w;
        const cz = sz / w;
        let spread = 0;
        for (const e of balls) {
          const p = world.require(e, "transform").pos;
          spread = Math.max(spread, Math.hypot(p.x - cx, p.z - cz));
        }
        target = new BABYLON.Vector3(cx * 0.6, 0, cz * 0.6);
        radius = clamp(spread * 1.5 + 15, 22, 44);
      }
    }

    const { clientWidth, clientHeight } = this.env.canvas;
    const framing = framingFor(clientWidth / clientHeight);
    camera.fov = framing.fov;

    const k = 1 - Math.exp(-dt * 2.5);
    BABYLON.Vector3.LerpToRef(this.baseTarget, target, k, this.baseTarget);
    this.punch = Math.max(0, this.punch - dt * 2.2);
    camera.radius = lerpNum(
      camera.radius,
      radius * framing.distance * this.zoom * (1 - this.punch * 0.12),
      1 - Math.exp(-dt * (1.8 + this.punch * 4)),
    );
    if (this.time - this.lastUserInput > 4) camera.alpha += dt * orbitSpeed;

    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    // Smooth layered-sine shake: reads as a rumble instead of per-frame jitter.
    const shake = this.trauma * this.trauma * 0.55;
    const t = this.time * 31;
    camera.target.set(
      this.baseTarget.x + wobble(t, 0) * shake,
      this.baseTarget.y + wobble(t, 1.7) * shake * 0.6,
      this.baseTarget.z + wobble(t, 3.1) * shake,
    );
  }
}

/** Cheap smooth noise in -1..1 from layered sines. */
function wobble(t: number, phase: number): number {
  return (
    Math.sin(t + phase) * 0.5 +
    Math.sin(t * 2.3 + phase * 1.9) * 0.3 +
    Math.sin(t * 4.7 + phase * 3.3) * 0.2
  );
}
