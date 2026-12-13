import * as BABYLON from "../babylon";
import type { DashPhase, Emotion, Rgb } from "../../components";
import type { Entity } from "../../core/World";
import type { Environment } from "../Environment";
import { toColor3 } from "../Materials";
import { FaceRig } from "./FaceRig";

/** Per-frame state the view needs, read from components by BallViewSystem. */
export interface BallSnapshot {
  x: number;
  z: number;
  height: number;
  vy: number;
  radius: number;
  facing: number;
  speed: number;
  dashPhase: DashPhase;
  dashDir: { x: number; z: number };
  windupProgress: number;
  bracing: boolean;
  shielded: boolean;
  spiked: boolean;
  stunned: boolean;
  hasted: boolean;
  raging: boolean;
  hpRatio: number;
  emotion: Emotion;
  falling: boolean;
  lookAt: { x: number; z: number } | null;
}

const TELEGRAPH_LENGTH = 4.2;

function fibonacciSphere(count: number): BABYLON.Vector3[] {
  const points: BABYLON.Vector3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    points.push(
      new BABYLON.Vector3(
        Math.cos(golden * i) * r,
        y,
        Math.sin(golden * i) * r,
      ),
    );
  }
  return points;
}

/**
 * Visual representation of one ball. Hierarchy:
 * root (position, uniform scale = diameter) -> squash -> yaw -> body + face.
 */
export class BallView {
  readonly root: BABYLON.TransformNode;
  readonly body: BABYLON.Mesh;
  private readonly squash: BABYLON.TransformNode;
  private readonly yaw: BABYLON.TransformNode;
  private readonly face: FaceRig;
  private readonly bodyMat: BABYLON.StandardMaterial;
  private readonly baseColor: BABYLON.Color3;
  private readonly baseEmissive: BABYLON.Color3;
  private readonly telegraph: BABYLON.TransformNode;
  private readonly telegraphMat: BABYLON.StandardMaterial;
  private readonly lane: BABYLON.Mesh;
  private readonly arrow: BABYLON.Mesh;
  private readonly trail: BABYLON.ParticleSystem;
  private spikes: BABYLON.Mesh | null = null;
  private shield: BABYLON.Mesh | null = null;
  private band: BABYLON.Mesh | null = null;
  private stars: BABYLON.TransformNode | null = null;

  private squashAmount = 0;
  private squashVel = 0;
  private flash = 0;
  private time = Math.random() * 10;

  constructor(
    private readonly env: Environment,
    readonly entity: Entity,
    color: Rgb,
  ) {
    const { scene, materials } = env;
    this.baseColor = toColor3(color);
    this.baseEmissive = this.baseColor.scale(0.12);

    this.root = new BABYLON.TransformNode(`ball${entity}`, scene);
    this.squash = new BABYLON.TransformNode("squash", scene);
    this.squash.parent = this.root;
    this.yaw = new BABYLON.TransformNode("yaw", scene);
    this.yaw.parent = this.squash;

    this.body = BABYLON.MeshBuilder.CreateSphere(
      "ballBody",
      { diameter: 1, segments: 28 },
      scene,
    );
    this.body.parent = this.yaw;
    this.body.metadata = { entity };
    this.bodyMat = new BABYLON.StandardMaterial(`ballMat${entity}`, scene);
    this.bodyMat.diffuseColor = this.baseColor;
    this.bodyMat.specularColor = new BABYLON.Color3(0.55, 0.55, 0.6);
    this.bodyMat.specularPower = 56;
    this.bodyMat.emissiveColor = this.baseEmissive;
    this.bodyMat.emissiveFresnelParameters = new BABYLON.FresnelParameters({
      bias: 0.62,
      power: 2.6,
      leftColor: BABYLON.Color3.Lerp(
        this.baseColor,
        BABYLON.Color3.White(),
        0.35,
      ),
      rightColor: BABYLON.Color3.Black(),
    });
    this.body.material = this.bodyMat;
    env.addShadowCaster(this.body);

    this.face = new FaceRig(scene, this.yaw, materials);

    this.telegraph = new BABYLON.TransformNode("telegraph", scene);
    this.telegraphMat = new BABYLON.StandardMaterial(
      `telegraph${entity}`,
      scene,
    );
    this.telegraphMat.disableLighting = true;
    this.telegraphMat.emissiveColor = BABYLON.Color3.Lerp(
      this.baseColor,
      BABYLON.Color3.White(),
      0.25,
    );
    this.telegraphMat.opacityTexture = env.textures.softDot;
    this.telegraphMat.alpha = 0;
    this.lane = BABYLON.MeshBuilder.CreateGround(
      "lane",
      { width: TELEGRAPH_LENGTH, height: 1 },
      scene,
    );
    this.lane.parent = this.telegraph;
    this.lane.material = this.telegraphMat;
    this.arrow = BABYLON.MeshBuilder.CreateDisc(
      "arrow",
      { radius: 0.45, tessellation: 3 },
      scene,
    );
    this.arrow.rotation.x = Math.PI / 2;
    this.arrow.parent = this.telegraph;
    this.arrow.material = this.telegraphMat;
    [this.lane, this.arrow].forEach((m) => (m.isPickable = false));
    this.telegraph.setEnabled(false);

    this.trail = new BABYLON.ParticleSystem(`trail${entity}`, 300, scene);
    this.trail.particleTexture = env.textures.softDot;
    this.trail.emitter = this.body;
    this.trail.minEmitBox = new BABYLON.Vector3(-0.2, -0.2, -0.2);
    this.trail.maxEmitBox = new BABYLON.Vector3(0.2, 0.2, 0.2);
    this.trail.color1 = new BABYLON.Color4(
      this.baseColor.r,
      this.baseColor.g,
      this.baseColor.b,
      0.9,
    );
    this.trail.color2 = new BABYLON.Color4(1, 1, 1, 0.6);
    this.trail.colorDead = new BABYLON.Color4(
      this.baseColor.r,
      this.baseColor.g,
      this.baseColor.b,
      0,
    );
    this.trail.minSize = 0.25;
    this.trail.maxSize = 0.6;
    this.trail.minLifeTime = 0.18;
    this.trail.maxLifeTime = 0.38;
    this.trail.emitRate = 0;
    this.trail.minEmitPower = 0;
    this.trail.maxEmitPower = 0.3;
    this.trail.blendMode = BABYLON.ParticleSystem.BLENDMODE_ADD;
    this.trail.start();

    this.body.isPickable = true;
  }

  /** Squash impulse (positive squashes, negative stretches). */
  bump(amount: number): void {
    this.squashVel += amount;
  }

  hitFlash(intensity: number): void {
    this.flash = Math.max(this.flash, Math.min(1, intensity));
  }

  sync(s: BallSnapshot, dt: number): void {
    this.time += dt;

    // Spring-damped squash & stretch.
    const accel = -220 * this.squashAmount - 16 * this.squashVel;
    this.squashVel += accel * dt;
    this.squashAmount = Math.max(
      -0.2,
      Math.min(0.35, this.squashAmount + this.squashVel * dt),
    );
    let sy =
      1 - this.squashAmount + Math.max(-0.08, Math.min(0.08, s.vy * 0.015));
    if (s.dashPhase === "windup") sy -= 0.2 * s.windupProgress;
    if (s.bracing) sy -= 0.12;
    sy = Math.max(0.6, Math.min(1.15, sy));
    const sxz = 1 / Math.sqrt(Math.max(0.4, sy));
    this.squash.scaling.set(sxz, sy, sxz);
    const dashing = s.dashPhase === "active";
    this.yaw.scaling.set(dashing ? 0.85 : 1, 1, dashing ? 1.25 : 1);

    const diameter = s.radius * 2;
    this.root.scaling.setAll(diameter);
    this.root.position.set(s.x, s.height + s.radius * sy, s.z);
    this.yaw.rotation.y = Math.PI / 2 - s.facing;

    // Pupils track the current target in the face's local frame.
    let lookX = 0;
    let lookY = s.falling ? -1 : s.vy > 3 ? 0.5 : 0;
    if (s.lookAt) {
      const dx = s.lookAt.x - s.x;
      const dz = s.lookAt.z - s.z;
      const len = Math.hypot(dx, dz) || 1;
      lookX = (dx / len) * Math.sin(s.facing) - (dz / len) * Math.cos(s.facing);
      lookY = Math.max(lookY, -0.2);
    }
    this.face.update(dt, s.falling ? "scared" : s.emotion, lookX, lookY);

    // Emissive: hit flash, low-health pulse, rage glow.
    this.flash = Math.max(0, this.flash - dt * 6);
    let emissive = this.baseEmissive.clone();
    if (s.hpRatio < 0.3)
      emissive = emissive.add(
        new BABYLON.Color3(0.5, 0.05, 0.05).scale(
          0.5 + 0.5 * Math.sin(this.time * 10),
        ),
      );
    if (s.raging)
      emissive = emissive.add(
        new BABYLON.Color3(0.25, 0.04, 0).scale(
          0.7 + 0.3 * Math.sin(this.time * 17),
        ),
      );
    if (this.flash > 0)
      emissive = emissive.add(new BABYLON.Color3(1, 1, 1).scale(this.flash));
    this.bodyMat.emissiveColor = emissive;
    this.bodyMat.diffuseColor = s.bracing
      ? BABYLON.Color3.Lerp(
          this.baseColor,
          new BABYLON.Color3(0.6, 0.65, 0.75),
          0.5,
        )
      : this.baseColor;

    this.updateTelegraph(s);
    this.updateAccessories(s, dt);
    this.trail.emitRate = dashing ? 320 : s.hasted && s.speed > 2 ? 45 : 0;
  }

  private updateTelegraph(s: BallSnapshot): void {
    const visible = s.dashPhase === "windup" && !s.falling;
    this.telegraph.setEnabled(visible);
    if (!visible) return;
    const angle = Math.atan2(s.dashDir.z, s.dashDir.x);
    this.telegraph.position.set(s.x, 0.05, s.z);
    this.telegraph.rotation.y = -angle;
    this.lane.scaling.z = s.radius * 2;
    this.lane.position.x = s.radius + TELEGRAPH_LENGTH / 2;
    this.arrow.position.x = s.radius + TELEGRAPH_LENGTH + 0.3;
    this.arrow.position.y = 0.01;
    this.telegraphMat.alpha = 0.25 + 0.6 * s.windupProgress;
  }

  private updateAccessories(s: BallSnapshot, dt: number): void {
    const { scene, materials } = this.env;

    if (s.spiked && !this.spikes) {
      const cones = fibonacciSphere(16).map((n) => {
        const cone = BABYLON.MeshBuilder.CreateCylinder(
          "spike",
          {
            height: 0.24,
            diameterTop: 0,
            diameterBottom: 0.13,
            tessellation: 6,
          },
          scene,
        );
        cone.position = n.scale(0.52);
        const q = new BABYLON.Quaternion();
        BABYLON.Quaternion.FromUnitVectorsToRef(BABYLON.Vector3.Up(), n, q);
        cone.rotationQuaternion = q;
        return cone;
      });
      this.spikes = BABYLON.Mesh.MergeMeshes(cones, true);
      if (this.spikes) {
        this.spikes.material = materials.bone;
        this.spikes.parent = this.squash;
        this.spikes.isPickable = false;
      }
    }
    this.spikes?.setEnabled(s.spiked);
    if (this.spikes) this.spikes.rotation.y += dt * 1.5;

    if (s.shielded && !this.shield) {
      this.shield = BABYLON.MeshBuilder.CreateSphere(
        "shield",
        { diameter: 1.5, segments: 18 },
        scene,
      );
      this.shield.material = materials.shield;
      this.shield.parent = this.root;
      this.shield.isPickable = false;
    }
    if (this.shield) {
      this.shield.setEnabled(s.shielded);
      const pulse = 1 + Math.sin(this.time * 4) * 0.03;
      this.shield.scaling.setAll(pulse);
    }

    if (s.bracing && !this.band) {
      this.band = BABYLON.MeshBuilder.CreateTorus(
        "braceBand",
        { diameter: 1.04, thickness: 0.12, tessellation: 28 },
        scene,
      );
      this.band.material = materials.steel;
      this.band.parent = this.squash;
      this.band.isPickable = false;
    }
    this.band?.setEnabled(s.bracing);

    if (s.stunned && !this.stars) {
      this.stars = new BABYLON.TransformNode("stars", scene);
      this.stars.parent = this.root;
      this.stars.position.y = 0.72;
      for (let i = 0; i < 3; i++) {
        const star = BABYLON.MeshBuilder.CreatePolyhedron(
          "star",
          { type: 0, size: 0.07 },
          scene,
        );
        const a = (i / 3) * Math.PI * 2;
        star.position.set(Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38);
        star.material = materials.star;
        star.parent = this.stars;
        star.isPickable = false;
      }
    }
    if (this.stars) {
      this.stars.setEnabled(s.stunned);
      this.stars.rotation.y += dt * 7;
    }
  }

  dispose(): void {
    this.env.removeShadowCaster(this.body);
    this.trail.dispose(false); // keep the shared softDot texture
    this.face.dispose();
    this.telegraph.dispose(false, false);
    this.telegraphMat.dispose();
    this.bodyMat.dispose();
    this.root.dispose(false, false);
  }
}
