import * as BABYLON from "babylonjs";
import type { MatchSession } from "../app/MatchSession";
import { PICKUPS, type PickupKind } from "../config/Pickups";
import type { FrameSystem } from "../core/System";
import type { Entity } from "../core/World";
import type { Environment } from "./Environment";
import { toColor3 } from "./Materials";

interface PickupView {
  root: BABYLON.TransformNode;
  gem: BABYLON.Mesh;
  age: number;
  leaving: number | null;
}

/** Floating gems with light beams marking power-ups. */
export class PickupViewSystem implements FrameSystem {
  private readonly views = new Map<Entity, PickupView>();
  private readonly materials = new Map<
    PickupKind,
    { gem: BABYLON.StandardMaterial; beam: BABYLON.StandardMaterial }
  >();
  private readonly unsubscribers: (() => void)[] = [];

  constructor(
    private readonly env: Environment,
    session: MatchSession,
  ) {
    this.unsubscribers.push(
      session.bus.on("pickupSpawned", ({ pickup, kind, pos }) =>
        this.create(pickup, kind, pos.x, pos.z),
      ),
      session.bus.on("pickupCollected", ({ pickup }) =>
        this.remove(pickup, true),
      ),
      session.bus.on("pickupExpired", ({ pickup }) =>
        this.remove(pickup, false),
      ),
    );
  }

  private materialsFor(kind: PickupKind) {
    let mats = this.materials.get(kind);
    if (!mats) {
      const color = toColor3(PICKUPS[kind].color);
      const gem = new BABYLON.StandardMaterial(`gem_${kind}`, this.env.scene);
      gem.diffuseColor = color;
      gem.emissiveColor = color.scale(0.75);
      gem.specularColor = new BABYLON.Color3(1, 1, 1);
      gem.specularPower = 128;
      const beam = new BABYLON.StandardMaterial(`beam_${kind}`, this.env.scene);
      beam.disableLighting = true;
      beam.emissiveColor = color;
      beam.alpha = 0.1;
      beam.backFaceCulling = false;
      mats = { gem, beam };
      this.materials.set(kind, mats);
    }
    return mats;
  }

  private create(pickup: Entity, kind: PickupKind, x: number, z: number): void {
    const { scene, textures } = this.env;
    const mats = this.materialsFor(kind);
    const root = new BABYLON.TransformNode(`pickup${pickup}`, scene);
    root.position.set(x, 0, z);
    root.scaling.setAll(0.01);

    const gem = BABYLON.MeshBuilder.CreatePolyhedron(
      "gem",
      { type: 1, size: 0.32 },
      scene,
    );
    gem.position.y = 0.8;
    gem.material = mats.gem;
    gem.parent = root;

    const beam = BABYLON.MeshBuilder.CreateCylinder(
      "beam",
      {
        diameterTop: 0.05,
        diameterBottom: 0.5,
        height: 4,
        tessellation: 16,
        cap: BABYLON.Mesh.NO_CAP,
      },
      scene,
    );
    beam.position.y = 2;
    beam.material = mats.beam;
    beam.parent = root;

    const halo = BABYLON.MeshBuilder.CreateGround(
      "halo",
      { width: 1.8, height: 1.8 },
      scene,
    );
    halo.position.y = 0.04;
    const haloMat = new BABYLON.StandardMaterial("halo", scene);
    haloMat.disableLighting = true;
    haloMat.emissiveColor = mats.gem.diffuseColor;
    haloMat.opacityTexture = textures.ring;
    halo.material = haloMat;
    halo.parent = root;

    [gem, beam, halo].forEach((m) => (m.isPickable = false));
    this.env.addShadowCaster(gem);
    this.views.set(pickup, { root, gem, age: 0, leaving: null });
  }

  private remove(pickup: Entity, collected: boolean): void {
    const view = this.views.get(pickup);
    if (!view) return;
    if (collected) {
      this.dispose1(view);
      this.views.delete(pickup);
    } else {
      view.leaving = 0.4;
    }
  }

  private dispose1(view: PickupView): void {
    this.env.removeShadowCaster(view.gem);
    view.root.getChildMeshes().forEach((m) => {
      if (m.name === "halo") m.material?.dispose();
    });
    view.root.dispose(false, false);
  }

  update(dt: number): void {
    for (const [e, view] of this.views) {
      view.age += dt;
      let scale = Math.min(1, view.age * 3);
      if (view.leaving !== null) {
        view.leaving -= dt;
        scale = Math.max(0, view.leaving / 0.4);
        if (view.leaving <= 0) {
          this.dispose1(view);
          this.views.delete(e);
          continue;
        }
      }
      view.root.scaling.setAll(Math.max(0.01, scale));
      view.gem.rotation.y += dt * 2;
      view.gem.position.y = 0.8 + Math.sin(view.age * 3) * 0.12;
    }
  }

  dispose(): void {
    this.unsubscribers.forEach((u) => u());
    this.views.forEach((v) => this.dispose1(v));
    this.views.clear();
    this.materials.forEach(({ gem, beam }) => {
      gem.dispose();
      beam.dispose();
    });
  }
}
