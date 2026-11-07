import {
  addScaled,
  angleOf,
  clamp,
  dot,
  fromAngle,
  len,
  lerp,
  lerpNum,
  normalize,
  scale,
  sub,
  type Vec2,
} from "../../../core/Vec2";
import { blend, seek } from "../Steering";
import {
  isTargetable,
  nameOf,
  type Tactic,
  type TacticContext,
} from "./Tactic";

type Plan = "charge" | "ringout" | "flank" | "punish";

/**
 * Close in on a target and dash into it. Cunning balls approach from the
 * centre side to knock targets outward (ring-out setup), circle behind
 * targets for backstabs, and go around braced targets instead of into them.
 */
export class HuntTactic implements Tactic {
  readonly id = "hunt" as const;
  readonly avoidEdges = true;

  execute(tc: TacticContext): boolean {
    const { sim, abilities, e, t, body, mover, brain, traits } = tc;
    const { world, config } = sim;
    if (!isTargetable(tc, brain.target)) return false;
    if (tc.safeRadius - len(t.pos) < 1 && !abilities.isWindingUp(e))
      return false;

    const target = brain.target;
    const tt = world.require(target, "transform");
    const tb = world.require(target, "body");
    const targetBracing = abilities.isBracing(target);
    const rSum = body.radius + tb.radius;
    const toTarget = sub(tt.pos, t.pos);
    const d = len(toTarget);

    const lead =
      lerpNum(config.ai.leadTime[0], config.ai.leadTime[1], traits.cunning) *
      clamp(d / 8, 0.3, 1.5);
    const aim = normalize(sub(addScaled(tt.pos, tb.vel, lead), t.pos));

    if (abilities.isWindingUp(e)) {
      const dash = world.require(e, "abilities").dash;
      abilities.aimDash(e, lerp(dash.dir, aim, 0.25 + traits.cunning * 0.6));
      mover.dir = aim;
      mover.throttle = 0.2;
      mover.face = angleOf(aim);
      return true;
    }
    if (abilities.isDashing(e)) return true;

    let plan: Plan = "charge";
    let approach: Vec2 | null = null;
    const targetDist = len(tt.pos);
    const outward = targetDist > 0.5 ? scale(tt.pos, 1 / targetDist) : null;
    const targetFacing = fromAngle(tt.facing);

    if (targetBracing && traits.cunning > 0.35) {
      plan = "flank";
      approach = addScaled(tt.pos, targetFacing, -(rSum + 1.5));
    } else if (
      outward &&
      traits.cunning > 0.4 &&
      tc.safeRadius - targetDist < 4.5
    ) {
      plan = "ringout";
      if (dot(aim, outward) < 0.75)
        approach = addScaled(tt.pos, outward, -(rSum + 2.4));
    } else if (traits.cunning > 0.6 && d < 8 && dot(aim, targetFacing) < 0.3) {
      plan = "flank";
      approach = addScaled(tt.pos, targetFacing, -(rSum + 2.6));
    } else if (world.get(target, "status")?.stun) {
      plan = "punish";
    }

    if (approach && d > rSum + 1.2) {
      const away =
        d < rSum + 1.8 ? normalize(scale(toTarget, -1)) : { x: 0, z: 0 };
      mover.dir = blend([seek(t.pos, approach), 1], [away, 1.4]);
    } else {
      mover.dir = aim;
      approach = null;
    }
    mover.throttle = 1;
    mover.face = d < 7 ? angleOf(aim) : null;

    const gap = d - rSum;
    const dashRange = lerpNum(
      config.ai.dashRange[0],
      config.ai.dashRange[1],
      traits.aggression,
    );
    const aligned = dot(fromAngle(t.facing), aim) > 0.8;
    const intoBrace = targetBracing && dot(targetFacing, aim) < -0.3;
    const respectsBrace =
      intoBrace &&
      traits.cunning * 0.7 + traits.patience * 0.5 > traits.aggression * 0.6;
    const reckless = traits.chaos > 0.6 || traits.caution < 0.2;

    if (
      !approach &&
      gap > 0.3 &&
      gap < dashRange &&
      aligned &&
      !respectsBrace &&
      abilities.canDash(e)
    ) {
      const travel =
        config.abilities.dash.speed * config.abilities.dash.duration + 2;
      const end = addScaled(t.pos, aim, Math.min(travel, d + 1.5));
      const safe = len(end) < tc.safeRadius - 0.4;
      if (safe || reckless) abilities.tryDash(e, aim);
    }

    const name = nameOf(tc, target);
    brain.intent =
      plan === "ringout"
        ? { icon: "🎯", text: `Lining up a ring-out on ${name}` }
        : plan === "flank"
          ? { icon: "🌀", text: `Flanking ${name}` }
          : plan === "punish"
            ? { icon: "💢", text: `Punishing ${name}` }
            : { icon: "⚔️", text: `Charging ${name}` };
    return true;
  }
}
