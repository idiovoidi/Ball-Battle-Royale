import { PICKUPS } from "../../../config/Pickups";
import {
  angleOf,
  fromAngle,
  len,
  normalize,
  scale,
  sub,
  type Vec2,
} from "../../../core/Vec2";
import { blend, orbit, seek } from "../Steering";
import {
  isTargetable,
  nameOf,
  type Tactic,
  type TacticContext,
} from "./Tactic";

export class IdleTactic implements Tactic {
  readonly id = "idle" as const;
  readonly avoidEdges = false;

  execute({ mover, brain }: TacticContext): boolean {
    mover.throttle = 0;
    mover.face = null;
    brain.intent = { icon: "…", text: "Getting ready" };
    return true;
  }
}

/** Run from nearby stronger balls while staying away from the edge. */
export class FleeTactic implements Tactic {
  readonly id = "flee" as const;
  readonly avoidEdges = true;

  execute(tc: TacticContext): boolean {
    const { sim, e, t, mover, brain } = tc;
    let away: Vec2 = { x: 0, z: 0 };
    for (const other of sim.world.query("transform", "health", "brain")) {
      if (other === e || sim.world.has(other, "falling")) continue;
      const offset = sub(t.pos, sim.world.require(other, "transform").pos);
      const d = len(offset);
      if (d < 8 && d > 1e-3)
        away = {
          x: away.x + offset.x / (d * d),
          z: away.z + offset.z / (d * d),
        };
    }
    if (len(away) < 1e-4) return brain.tacticTime < 0.5;
    const toCenter =
      len(t.pos) > 0.5 ? normalize(scale(t.pos, -1)) : { x: 0, z: 0 };
    mover.dir = blend([normalize(away), 1], [toCenter, 0.6]);
    mover.throttle = 1;
    mover.face = null;
    brain.intent = { icon: "🏃", text: "Running away" };
    return brain.tacticTime < 2.5;
  }
}

/** Get back toward the middle when near the edge or on a crumbling ring. */
export class RecenterTactic implements Tactic {
  readonly id = "recenter" as const;
  readonly avoidEdges = false;

  execute(tc: TacticContext): boolean {
    const { sim, t, mover, brain } = tc;
    const d = len(t.pos);
    const goalRadius = Math.min(d, tc.safeRadius * 0.45);
    const goal = d > 1e-3 ? scale(t.pos, goalRadius / d) : t.pos;
    const safe =
      tc.safeRadius - d > sim.config.ai.edgeComfort + 1 &&
      !sim.arena.isWarnedAt(t.pos);
    if (safe || d < 0.5) return false;
    mover.dir = seek(t.pos, goal);
    mover.throttle = 1;
    mover.face = null;
    brain.intent = sim.arena.isWarnedAt(t.pos)
      ? { icon: "⚠️", text: "Escaping the collapse" }
      : { icon: "🧭", text: "Backing off the edge" };
    return true;
  }
}

export class CollectTactic implements Tactic {
  readonly id = "collect" as const;
  readonly avoidEdges = true;

  execute(tc: TacticContext): boolean {
    const { sim, t, mover, brain } = tc;
    const pickup = brain.pickup;
    if (pickup === null || !sim.world.isAlive(pickup)) return false;
    const pos = sim.world.require(pickup, "transform").pos;
    mover.dir = seek(t.pos, pos);
    mover.throttle = 1;
    mover.face = null;
    const def = PICKUPS[sim.world.require(pickup, "pickup").kind];
    brain.intent = { icon: def.icon, text: `Grabbing ${def.label}` };
    return true;
  }
}

/** Circle a target at a distance, waiting for an opening. */
export class StalkTactic implements Tactic {
  readonly id = "stalk" as const;
  readonly avoidEdges = true;

  execute(tc: TacticContext): boolean {
    const { sim, t, mover, brain } = tc;
    if (!isTargetable(tc, brain.target) || brain.tacticTime > 2.5) return false;
    const center = sim.world.require(brain.target, "transform").pos;
    mover.dir = orbit(
      t.pos,
      center,
      sim.config.ai.stalkDistance,
      brain.orbitSide,
    );
    mover.throttle = 0.65;
    mover.face = angleOf(sub(center, t.pos));
    brain.intent = { icon: "👀", text: `Stalking ${nameOf(tc, brain.target)}` };
    return true;
  }
}

export class WanderTactic implements Tactic {
  readonly id = "wander" as const;
  readonly avoidEdges = true;

  execute(tc: TacticContext): boolean {
    const { sim, t, mover, brain, dt } = tc;
    brain.wanderAngle += sim.rng.range(-2.5, 2.5) * dt;
    const toCenter =
      len(t.pos) > 0.5 ? normalize(scale(t.pos, -1)) : { x: 0, z: 0 };
    mover.dir = blend([fromAngle(brain.wanderAngle), 1], [toCenter, 0.25]);
    mover.throttle = 0.5;
    mover.face = null;
    brain.intent = { icon: "💤", text: "Wandering" };
    return brain.tacticTime < 1.5;
  }
}

export class CelebrateTactic implements Tactic {
  readonly id = "celebrate" as const;
  readonly avoidEdges = false;

  execute({ t, mover, brain, dt, sim }: TacticContext): boolean {
    mover.throttle = 0;
    mover.face = t.facing + dt * 6;
    if (t.grounded && t.y <= 0) {
      t.vy = sim.rng.range(5, 7);
      t.grounded = false;
    }
    brain.intent = { icon: "🏆", text: "Victory!" };
    return true;
  }
}
