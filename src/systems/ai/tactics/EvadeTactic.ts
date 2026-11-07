import {
  addScaled,
  angleOf,
  dot,
  len,
  normalize,
  perp,
  scale,
  sub,
} from "../../../core/Vec2";
import {
  isTargetable,
  nameOf,
  type Tactic,
  type TacticContext,
} from "./Tactic";

/** React to a noticed dash: brace to block it, dodge out of the lane, or sidestep. */
export class EvadeTactic implements Tactic {
  readonly id = "evade" as const;
  readonly avoidEdges = true;

  execute(tc: TacticContext): boolean {
    const { sim, abilities, e, t, mover, brain } = tc;
    const attacker = brain.threat;
    const done =
      brain.tacticTime > sim.config.ai.evadeDuration && !abilities.isBracing(e);
    if (!isTargetable(tc, attacker) || done) {
      brain.threat = null;
      return false;
    }
    const attackerActive =
      abilities.isWindingUp(attacker) || abilities.isDashing(attacker);
    if (!attackerActive && brain.tacticTime > 0.25 && !abilities.isBracing(e)) {
      brain.threat = null;
      return false;
    }

    const at = sim.world.require(attacker, "transform");
    const dashDir = sim.world.require(attacker, "abilities").dash.dir;
    const fromAttacker = sub(t.pos, at.pos);
    let side = normalize(perp(dashDir));
    if (dot(side, fromAttacker) < 0) side = scale(side, -1);
    const landing = addScaled(t.pos, side, 2);
    if (tc.safeRadius - len(landing) < 0.8) side = scale(side, -1);

    const faceAttacker = angleOf(scale(fromAttacker, -1));
    const name = nameOf(tc, attacker);

    if (
      brain.evadeMode === "brace" &&
      (abilities.isBracing(e) || abilities.tryBrace(e, faceAttacker))
    ) {
      mover.throttle = 0;
      mover.face = faceAttacker;
      brain.intent = { icon: "🛡️", text: `Bracing against ${name}` };
      return true;
    }

    if (brain.evadeMode === "dodge" && brain.tacticTime < 0.1)
      abilities.tryDodge(e, side);
    mover.dir = side;
    mover.throttle = 1;
    mover.face = faceAttacker;
    brain.intent = { icon: "💨", text: `Dodging ${name}` };
    return true;
  }
}
