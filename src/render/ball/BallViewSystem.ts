import * as BABYLON from "../babylon";
import type { MatchSession } from "../../app/MatchSession";
import type { FrameSystem } from "../../core/System";
import type { Entity } from "../../core/World";
import type { FeelingReader, Gaze } from "../../feelings/Feeling";
import { guarded } from "../../utils/Decorators";
import type { Environment } from "../Environment";
import { BallView, type BallSnapshot } from "./BallView";

/** Keeps a BallView per ball entity in sync with simulation components. */
export class BallViewSystem implements FrameSystem {
  private readonly views = new Map<Entity, BallView>();
  private readonly crown: BABYLON.TransformNode;
  private readonly unsubscribers: (() => void)[] = [];
  private time = 0;

  constructor(
    private readonly env: Environment,
    private readonly session: MatchSession,
    private readonly feelings: FeelingReader,
  ) {
    const { world, bus } = session;
    for (const e of world.query(
      "identity",
      "transform",
      "body",
      "personality",
    )) {
      this.views.set(
        e,
        new BallView(
          env,
          e,
          world.require(e, "identity").color,
          world.require(e, "personality").archetype,
        ),
      );
    }
    this.crown = this.createCrown();

    this.unsubscribers.push(
      bus.on("impact", ({ a, b, attacker, strength, point }) => {
        const k = Math.min(1, strength / 12);
        for (const e of [a, b]) {
          const view = this.views.get(e);
          view?.bump(0.2 + k * 1.2);
          const pos = world.get(e, "transform")?.pos;
          if (pos)
            view?.hit(
              Math.atan2(point.z - pos.z, point.x - pos.x),
              1.5 + k * 6.5,
            );
          view?.hitFlash(e === attacker ? k * 0.4 : k * 0.9);
        }
      }),
      bus.on("landed", ({ entity, speed }) =>
        this.views.get(entity)?.bump(Math.min(3.2, speed * 0.28)),
      ),
      bus.on("bumperHit", ({ ball }) => this.views.get(ball)?.bump(2)),
      bus.on("dashStarted", ({ entity }) => this.views.get(entity)?.bump(-2.2)),
      bus.on("damaged", ({ target, amount }) => {
        if (amount > 0)
          this.views.get(target)?.hitFlash(Math.min(1, amount / 20));
      }),
      bus.on("eliminated", ({ victim }) => {
        const view = this.views.get(victim);
        if (view) {
          if (this.crown.parent === view.root) this.crown.parent = null;
          view.dispose();
          this.views.delete(victim);
        }
      }),
    );
  }

  private createCrown(): BABYLON.TransformNode {
    const { scene, materials } = this.env;
    const root = new BABYLON.TransformNode("crown", scene);
    const band = BABYLON.MeshBuilder.CreateCylinder(
      "crownBand",
      {
        diameterTop: 0.5,
        diameterBottom: 0.42,
        height: 0.16,
        tessellation: 20,
        cap: BABYLON.Mesh.NO_CAP,
      },
      scene,
    );
    band.parent = root;
    const points = Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * Math.PI * 2;
      const spike = BABYLON.MeshBuilder.CreateCylinder(
        "crownSpike",
        { height: 0.18, diameterTop: 0, diameterBottom: 0.1, tessellation: 4 },
        scene,
      );
      spike.position.set(Math.cos(a) * 0.23, 0.15, Math.sin(a) * 0.23);
      spike.parent = root;
      return spike;
    });
    [band, ...points].forEach((m) => {
      m.material = materials.gold;
      m.isPickable = false;
      (m as BABYLON.Mesh).material!.backFaceCulling = false;
    });
    root.setEnabled(false);
    return root;
  }

  get(entity: Entity): BallView | undefined {
    return this.views.get(entity);
  }

  entityFromMesh(mesh: BABYLON.AbstractMesh | null | undefined): Entity | null {
    const entity = mesh?.metadata?.entity;
    return typeof entity === "number" && this.views.has(entity) ? entity : null;
  }

  private resolveGaze(gaze: Gaze | null): BallSnapshot["lookAt"] {
    if (!gaze) return null;
    switch (gaze.at) {
      case "viewer":
        return this.env.camera.position;
      case "point":
        return gaze;
      case "ball": {
        const t = this.session.world.get(gaze.ball, "transform");
        const body = this.session.world.get(gaze.ball, "body");
        return t && body
          ? { x: t.pos.x, y: t.y + body.radius * 1.2, z: t.pos.z }
          : null;
      }
    }
  }

  @guarded()
  update(dt: number): void {
    this.time += dt;
    const { world, match } = this.session;
    const winner = match.phase === "finished" ? match.winner : null;
    const leader = winner ?? match.killLeader;

    for (const [e, view] of this.views) {
      const t = world.get(e, "transform");
      const body = world.get(e, "body");
      if (!t || !body) continue;
      const abilities = world.get(e, "abilities");
      const status = world.get(e, "status");
      const health = world.get(e, "health");
      const feeling = this.feelings.of(e);
      const dash = abilities?.dash;

      const snapshot: BallSnapshot = {
        x: t.pos.x,
        z: t.pos.z,
        height: t.y,
        vy: t.vy,
        radius: body.radius,
        facing: t.facing,
        speed: Math.hypot(body.vel.x, body.vel.z),
        dashPhase: dash?.phase ?? "ready",
        dashDir: dash?.dir ?? { x: 1, z: 0 },
        windupProgress:
          dash?.phase === "windup"
            ? 1 - dash.t / this.session.config.abilities.dash.windup
            : 0,
        bracing: abilities?.brace.active ?? false,
        shielded: (status?.shield ?? 0) > 0,
        spiked: (status?.spikes ?? 0) > 0,
        stunned: (status?.stun ?? 0) > 0,
        hasted: (status?.haste ?? 0) > 0,
        raging: status?.rage ?? false,
        hpRatio: health ? health.hp / health.max : 1,
        mood: feeling?.mood ?? "focused",
        gesture: feeling?.gesture ?? null,
        falling: world.has(e, "falling"),
        lookAt: this.resolveGaze(feeling?.gaze ?? null),
        turnHead: feeling?.turn ?? false,
        viewer: this.env.camera.position,
      };
      view.sync(snapshot, dt);
    }

    const leaderView = leader !== null ? this.views.get(leader) : undefined;
    if (leaderView) {
      if (this.crown.parent !== leaderView.root)
        this.crown.parent = leaderView.root;
      this.crown.setEnabled(true);
      // Worn on the back of the head, clear of the face.
      const h = leaderView.heading;
      const bob = Math.sin(this.time * 3) * 0.02;
      this.crown.position.set(
        Math.cos(h) * -0.17,
        0.53 + bob,
        Math.sin(h) * -0.17,
      );
      this.crown.rotation.set(-0.34, Math.PI / 2 - h, 0.08);
    } else {
      this.crown.setEnabled(false);
    }
  }

  dispose(): void {
    this.unsubscribers.forEach((u) => u());
    this.crown.dispose(false, false);
    this.views.forEach((v) => v.dispose());
    this.views.clear();
  }
}
