import type { TacticId } from "../../../components";
import { EvadeTactic } from "./EvadeTactic";
import { HuntTactic } from "./HuntTactic";
import {
  CelebrateTactic,
  CollectTactic,
  FleeTactic,
  IdleTactic,
  RecenterTactic,
  StalkTactic,
  WanderTactic,
} from "./MovementTactics";
import type { Tactic } from "./Tactic";

export type { Tactic, TacticContext } from "./Tactic";

export function createTacticRegistry(): Record<TacticId, Tactic> {
  return {
    idle: new IdleTactic(),
    hunt: new HuntTactic(),
    evade: new EvadeTactic(),
    flee: new FleeTactic(),
    recenter: new RecenterTactic(),
    collect: new CollectTactic(),
    stalk: new StalkTactic(),
    wander: new WanderTactic(),
    celebrate: new CelebrateTactic(),
  };
}
