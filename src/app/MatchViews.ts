import type * as BABYLON from "../render/babylon";
import type { FrameSystem } from "../core/System";
import type { Entity } from "../core/World";
import { ArenaView } from "../render/arena/ArenaView";
import { BallViewSystem } from "../render/ball/BallViewSystem";
import type { Environment } from "../render/Environment";
import { FxSystem } from "../render/FxSystem";
import { PickupViewSystem } from "../render/PickupViewSystem";
import { attempt } from "../utils/Decorators";
import type { MatchSession } from "./MatchSession";

/** All render systems that belong to a single match; disposed together. */
export class MatchViews {
  private readonly balls: BallViewSystem;
  private readonly systems: FrameSystem[];

  constructor(env: Environment, session: MatchSession) {
    this.balls = new BallViewSystem(env, session);
    this.systems = [
      new ArenaView(env, session),
      this.balls,
      new PickupViewSystem(env, session),
      new FxSystem(env, session),
    ];
  }

  entityFromMesh(mesh: BABYLON.AbstractMesh | null | undefined): Entity | null {
    return this.balls.entityFromMesh(mesh);
  }

  update(dt: number): void {
    for (const system of this.systems) system.update(dt);
  }

  dispose(): void {
    for (const system of this.systems)
      attempt("MatchViews.dispose", () => system.dispose(), undefined);
  }
}
