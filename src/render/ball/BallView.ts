import * as BABYLON from "../babylon";
import type { DashPhase, Rgb } from "../../components";
import type { ArchetypeId } from "../../config/Archetypes";
import { angleDiff } from "../../core/Vec2";
import type { Entity } from "../../core/World";
import type { Gesture, Mood } from "../../feelings/Feeling";
import type { Environment } from "../Environment";
import { toColor3 } from "../Materials";
import { FaceRig } from "./FaceRig";
import { headAngle, playGesture, REST, type BodyPose } from "./Acting";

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
  mood: Mood;
  gesture: Gesture | null;
  falling: boolean;
  /** World position the eyes are on, if any. */
  lookAt: { x: number; y: number; z: number } | null;
  /** Turn the head toward `lookAt` instead of the way the ball faces. */
  turnHead: boolean;
  /** Where the viewer is; faces turn partly toward them to stay readable. */
  viewer: { x: number; y: number; z: number };
}

const TELEGRAPH_LENGTH = 4.2;
/** Longest step the body's springs take at once, in seconds. */
const STEP = 0.02;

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
 * root (position, uniform scale = diameter) -> squash (turned so its X axis
 * points along the last hit) -> yaw (the way it moves) -> body and head.
 */
export class BallView {
  readonly root: BABYLON.TransformNode;
  readonly body: BABYLON.Mesh;
  private readonly squash: BABYLON.TransformNode;
  private readonly yaw: BABYLON.TransformNode;
  private readonly head: BABYLON.TransformNode;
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
  /** Dent from the last hit: how deep, and which way it came from. */
  private dent = 0;
  private dentVel = 0;
  private dentAngle = 0;
  private flash = 0;
  private headYaw: number | null = null;
  private headVel = 0;
  private headPitch = 0;
  private headRoll = 0;
  private gesture: Gesture | null = null;
  private gestureT = 0;
  private gestureWeight = 0;
  private readonly pose: BodyPose = { ...REST };
  private time = Math.random() * 10;

  constructor(
    private readonly env: Environment,
    readonly entity: Entity,
    color: Rgb,
    archetype: ArchetypeId,
  ) {
    const { scene } = env;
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

    this.head = new BABYLON.TransformNode("head", scene);
    this.head.parent = this.yaw;
    this.face = new FaceRig(env.faces, this.head, archetype, color);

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

  /** World direction the face points in. */
  get heading(): number {
    return this.headYaw ?? 0;
  }

  /** Dents the ball on the side facing `angle` (world direction). */
  hit(angle: number, amount: number): void {
    this.dentAngle = angle;
    this.dentVel += amount;
  }

  hitFlash(intensity: number): void {
    this.flash = Math.max(this.flash, Math.min(1, intensity));
  }

  sync(s: BallSnapshot, dt: number): void {
    this.time += dt;

    this.settle(dt);
    const pose = this.act(s, dt);

    let sy =
      1 -
      this.squashAmount +
      pose.stretch +
      Math.max(-0.08, Math.min(0.08, s.vy * 0.015));
    if (s.dashPhase === "windup") sy -= 0.2 * s.windupProgress;
    if (s.bracing) sy -= 0.12;
    sy += this.breath(s);
    sy = Math.max(0.6, Math.min(1.18, sy));
    const sxz = 1 / Math.sqrt(Math.max(0.4, sy));
    const across = 1 / Math.sqrt(1 - this.dent);
    this.squash.rotation.y = -this.dentAngle;
    this.squash.scaling.set(sxz * (1 - this.dent), sy * across, sxz * across);
    const dashing = s.dashPhase === "active";
    const rush = Math.min(1, s.speed / 9) * 0.07;
    this.yaw.scaling.set(
      dashing ? 0.85 : 1 - rush * 0.5,
      1,
      dashing ? 1.25 : 1 + rush,
    );

    const diameter = s.radius * 2;
    this.root.scaling.setAll(diameter * pose.scale);
    this.root.position.set(
      s.x + pose.x * diameter,
      s.height + s.radius * sy * across * pose.scale + pose.y * diameter,
      s.z,
    );
    this.yaw.rotation.y = Math.PI / 2 - s.facing + this.dentAngle;
    this.aimHead(s, pose, dt);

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

  /** Springs for squash and dent, in steps small enough for slow frames. */
  private settle(dt: number): void {
    const steps = Math.max(1, Math.ceil(dt / STEP));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.squashVel += (-220 * this.squashAmount - 16 * this.squashVel) * h;
      this.squashAmount = Math.max(
        -0.2,
        Math.min(0.35, this.squashAmount + this.squashVel * h),
      );
      this.dentVel += (-260 * this.dent - 15 * this.dentVel) * h;
      this.dent = Math.max(-0.18, Math.min(0.36, this.dent + this.dentVel * h));
    }
  }

  /** Advances the current gesture and fades it in and out. */
  private act(s: BallSnapshot, dt: number): BodyPose {
    if (s.gesture !== null && s.gesture !== this.gesture) {
      this.gesture = s.gesture;
      this.gestureT = 0;
    }
    const on = s.gesture !== null ? 1 : 0;
    this.gestureWeight += (on - this.gestureWeight) * (1 - Math.exp(-dt * 11));
    this.gestureT += dt;
    if (this.gesture !== null && on === 0 && this.gestureWeight < 0.02)
      this.gesture = null;
    return playGesture(
      this.gesture,
      this.gestureT,
      this.gestureWeight,
      this.pose,
    );
  }

  /** Slow at rest, panting when badly hurt. */
  private breath(s: BallSnapshot): number {
    const tired = s.mood === "weary" || s.hpRatio < 0.3;
    return Math.sin(this.time * (tired ? 11 : 2.6)) * (tired ? 0.035 : 0.014);
  }

  /** Turns the head, cheating it toward the viewer, and points the eyes. */
  private aimHead(s: BallSnapshot, pose: BodyPose, dt: number): void {
    const wanted =
      s.turnHead && s.lookAt
        ? Math.atan2(s.lookAt.z - s.z, s.lookAt.x - s.x)
        : s.facing;
    const vx = s.viewer.x - s.x;
    const vy = s.viewer.y - (s.height + s.radius);
    const vz = s.viewer.z - s.z;
    const toViewer = Math.atan2(vz, vx);
    this.headYaw ??= toViewer;
    const goal = headAngle(wanted, toViewer, this.headYaw);

    // A slightly springy neck.
    const steps = Math.max(1, Math.ceil(dt / STEP));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.headVel +=
        (angleDiff(this.headYaw, goal) * 170 - this.headVel * 19) * h;
      this.headYaw += this.headVel * h;
    }
    const k = 1 - Math.exp(-dt * 12);
    const elevation = Math.atan2(vy, Math.hypot(vx, vz));
    this.headPitch += (elevation * 0.85 + pose.pitch - this.headPitch) * k;
    this.headRoll += (pose.roll - this.headRoll) * k;
    const angle = this.headYaw + pose.yaw;
    this.head.rotation.set(-this.headPitch, s.facing - angle, this.headRoll);

    let lookX = 0;
    let lookY = 0;
    if (s.lookAt) {
      const dx = s.lookAt.x - s.x;
      const dy = s.lookAt.y - (s.height + s.radius * 1.2);
      const dz = s.lookAt.z - s.z;
      const right = dx * Math.sin(angle) - dz * Math.cos(angle);
      const ahead = dx * Math.cos(angle) + dz * Math.sin(angle);
      const sin = Math.sin(this.headPitch);
      const cos = Math.cos(this.headPitch);
      const up = dy * cos - ahead * sin;
      const depth = ahead * cos + dy * sin;
      // Behind the head: strain toward that side.
      const reach = Math.hypot(right, up, Math.max(0, depth)) || 1;
      lookX = right / reach;
      lookY = up / reach;
    }
    // From far off, features grow a little so they still read.
    const far = Math.min(1, Math.max(0, (Math.hypot(vx, vy, vz) - 14) / 18));
    this.face.update(dt, s.mood, lookX, lookY, pose.voice, far);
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
    if (this.spikes) this.spikes.rotation.y = this.time * 1.5 + this.dentAngle;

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
