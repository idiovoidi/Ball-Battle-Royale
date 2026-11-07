import type { RingDef } from "../config/GameConfig";
import type { Random } from "../core/Random";
import { len, type Vec2 } from "../core/Vec2";

export interface SegmentState {
  index: number;
  a0: number;
  a1: number;
  solid: boolean;
  collapseAt: number | null;
}

export interface RingState {
  index: number;
  inner: number;
  outer: number;
  segments: SegmentState[];
  warned: boolean;
  collapsing: boolean;
}

const TAU = Math.PI * 2;

/** Concentric, segmented floating platform. Segments fall away as rings collapse. */
export class ArenaState {
  readonly rings: RingState[];

  constructor(defs: readonly RingDef[]) {
    this.rings = defs.map((def, index) => {
      const step = TAU / def.segments;
      return {
        index,
        inner: def.inner,
        outer: def.outer,
        warned: false,
        collapsing: false,
        segments: Array.from({ length: def.segments }, (_, i) => ({
          index: i,
          a0: i * step,
          a1: (i + 1) * step,
          solid: true,
          collapseAt: null,
        })),
      };
    });
  }

  get maxRadius(): number {
    return this.rings[this.rings.length - 1].outer;
  }

  ringIndexAt(distance: number): number {
    for (const ring of this.rings) {
      if (distance >= ring.inner && distance < ring.outer) return ring.index;
    }
    return -1;
  }

  segmentIndexAt(ring: RingState, pos: Vec2): number {
    let angle = Math.atan2(pos.z, pos.x);
    if (angle < 0) angle += TAU;
    return Math.min(
      ring.segments.length - 1,
      Math.floor(angle / (TAU / ring.segments.length)),
    );
  }

  isSolidAt(pos: Vec2): boolean {
    const index = this.ringIndexAt(len(pos));
    if (index < 0) return false;
    const ring = this.rings[index];
    return ring.segments[this.segmentIndexAt(ring, pos)].solid;
  }

  /** Outer radius of the outermost ring that is neither warned nor collapsing. */
  safeRadius(): number {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const ring = this.rings[i];
      if (!ring.warned && !ring.collapsing) return ring.outer;
    }
    return this.rings[0].outer;
  }

  /** Outer radius of the outermost ring with any solid segment. */
  solidRadius(): number {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      if (this.rings[i].segments.some((s) => s.solid))
        return this.rings[i].outer;
    }
    return 0;
  }

  isWarnedAt(pos: Vec2): boolean {
    const index = this.ringIndexAt(len(pos));
    return (
      index >= 0 && (this.rings[index].warned || this.rings[index].collapsing)
    );
  }

  randomSafePoint(rng: Random, margin: number): Vec2 {
    const radius = Math.max(0.5, this.safeRadius() - margin);
    const r = radius * Math.sqrt(rng.next());
    const a = rng.next() * TAU;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r };
  }
}
