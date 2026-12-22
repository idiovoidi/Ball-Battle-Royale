import * as BABYLON from "../babylon";
import type { Rgb } from "../../components";
import type { ArchetypeId } from "../../config/Archetypes";
import type { Mood } from "../../feelings/Feeling";
import {
  expressionFor,
  FEATURES,
  type Expression,
  type Features,
  type MouthId,
} from "./Expressions";
import { EYE, type FaceParts } from "./FaceParts";

interface Eye {
  side: 1 | -1;
  size: number;
  white: BABYLON.InstancedMesh;
  pupil: BABYLON.InstancedMesh;
  glint: BABYLON.InstancedMesh;
  upper: BABYLON.InstancedMesh;
  lower: BABYLON.InstancedMesh;
  brow: BABYLON.InstancedMesh;
}

const EYE_X = 0.172;
const EYE_Y = 0.11;
const EYE_Z = 0.385;
const MOUTH_Y = -0.165;
const MOUTH_Z = Math.sqrt(0.25 - MOUTH_Y * MOUTH_Y) + 0.012;
/** Lid angles, from tucked behind the eye to fully over it. */
const LID_OPEN = -0.95;
const LID_SHUT = 1.3;
const BLINK = 0.15;

/** Pose fields that ease between moods; the mouth shape swaps instead. */
const BLENDED = [
  "mouthW",
  "mouthH",
  "lid",
  "slant",
  "cheek",
  "wide",
  "pupil",
  "browLift",
] as const;

/**
 * Cartoon face on the unit ball (radius 0.5, facing +Z): big eyes with lids
 * that can droop, slant and squeeze, brows, and a mouth that changes shape.
 */
export class FaceRig {
  private readonly eyes: Eye[];
  private readonly mouths = new Map<MouthId, BABYLON.InstancedMesh>();
  private readonly features: Features;
  private readonly pose: Expression;
  private mouthPop = 1;
  private blinkIn = 1 + Math.random() * 3;
  private blinkT = 0;
  private lookX = 0;
  private lookY = 0;
  private dartIn = 0;
  private dartX = 0;
  private dartY = 0;
  private time = Math.random() * 10;

  constructor(
    private readonly parts: FaceParts,
    private readonly head: BABYLON.TransformNode,
    private readonly archetype: ArchetypeId,
    color: Rgb,
  ) {
    this.features = FEATURES[archetype];
    this.pose = { ...expressionFor("focused", archetype) };
    const lidColor = new BABYLON.Color4(
      color.r * 0.88,
      color.g * 0.88,
      color.b * 0.88,
      1,
    );
    this.eyes = ([-1, 1] as const).map((side, i) => {
      const white = parts.create("white", head);
      white.position.set(EYE_X * side, EYE_Y, EYE_Z);
      const upper = parts.create("lid", white);
      const lower = parts.create("lid", white);
      parts.create("lash", upper);
      upper.instancedBuffers.color = lidColor;
      lower.instancedBuffers.color = lidColor;
      return {
        side,
        size: this.features.eyes[i],
        white,
        upper,
        lower,
        pupil: parts.create("pupil", white),
        glint: parts.create("glint", white),
        brow: parts.create("brow", head),
      };
    });
    this.mouth(this.pose.mouth).setEnabled(true);
  }

  private mouth(id: MouthId): BABYLON.InstancedMesh {
    let mesh = this.mouths.get(id);
    if (!mesh) {
      mesh = this.parts.create(id, this.head);
      mesh.position.set(0, MOUTH_Y, MOUTH_Z);
      mesh.rotation.x = Math.asin(-MOUTH_Y / 0.5);
      this.mouths.set(id, mesh);
    }
    return mesh;
  }

  /**
   * `lookX`/`lookY` in [-1, 1] relative to the face; `voice` in [0, 1] opens
   * and shuts the mouth, for laughing; `far` in [0, 1] exaggerates the
   * features for a distant viewer.
   */
  update(
    dt: number,
    mood: Mood,
    lookX: number,
    lookY: number,
    voice: number,
    far: number,
  ): void {
    this.time += dt;
    const goal = expressionFor(mood, this.archetype);
    const { pose } = this;
    if (pose.mouth !== goal.mouth) {
      this.mouth(pose.mouth).setEnabled(false);
      this.mouth(goal.mouth).setEnabled(true);
      pose.mouth = goal.mouth;
      this.mouthPop = 0.45;
    }
    const k = 1 - Math.exp(-dt * 16);
    for (const key of BLENDED) pose[key] += (goal[key] - pose[key]) * k;
    this.mouthPop += (1 - this.mouthPop) * k;

    const mouth = this.mouth(pose.mouth);
    mouth.scaling.set(
      pose.mouthW * (0.6 + 0.4 * this.mouthPop) * (1 + far * 0.2),
      pose.mouthH * this.mouthPop * (1 - voice * 0.45) * (1 + far * 0.35),
      1,
    );

    this.blinkIn -= dt;
    if (this.blinkIn <= 0) {
      this.blinkT = BLINK;
      // Now and then a quick double blink.
      this.blinkIn = Math.random() < 0.2 ? 0.28 : 1.6 + Math.random() * 3.6;
    }
    this.blinkT = Math.max(0, this.blinkT - dt);
    const blink = Math.sin((this.blinkT / BLINK) * Math.PI);

    this.updateGaze(dt, mood, lookX, lookY);
    for (const eye of this.eyes) this.poseEye(eye, mood, blink, far);
  }

  /** Eyes jump to what they look at, then make tiny restless darts. */
  private updateGaze(dt: number, mood: Mood, x: number, y: number): void {
    this.dartIn -= dt;
    if (this.dartIn <= 0) {
      const nervous = mood === "scared" || mood === "terrified";
      const reach = nervous ? 0.32 : 0.13;
      this.dartIn = (nervous ? 0.12 : 0.4) + Math.random() * 0.8;
      this.dartX = (Math.random() - 0.5) * 2 * reach;
      this.dartY = (Math.random() - 0.5) * reach;
    }
    const k = 1 - Math.exp(-dt * 26);
    this.lookX += (x + this.dartX - this.lookX) * k;
    this.lookY += (y + this.dartY - this.lookY) * k;
    const reach = Math.hypot(this.lookX, this.lookY);
    if (reach > 1) {
      this.lookX /= reach;
      this.lookY /= reach;
    }
  }

  private poseEye(eye: Eye, mood: Mood, blink: number, far: number): void {
    const { pose } = this;
    const { side, white, pupil, glint, upper, lower, brow } = eye;
    const size = pose.wide * eye.size * (1 + far * 0.16);
    white.scaling.setAll(size);

    let x = this.lookX * 0.078;
    let y = this.lookY * 0.072;
    if (mood === "dizzy") {
      x = Math.cos(this.time * 9 * side) * 0.07;
      y = Math.sin(this.time * 9 * side) * 0.07;
    }
    const r = EYE / 2;
    const z = Math.sqrt(Math.max(0, r * r - x * x - y * y)) - 0.035;
    pupil.position.set(x, y, z);
    pupil.scaling.set(pose.pupil, pose.pupil, 0.55);
    glint.position.set(x - 0.035, y + 0.045, z + 0.034);
    const spark = Math.min(1.25, pose.pupil);
    glint.scaling.set(spark, spark, 0.6);

    let lid = pose.lid;
    let slant = pose.slant * side;
    let lift = pose.browLift;
    if (mood === "smug" || mood === "scheming" || mood === "winking") {
      // One brow up is half the joke.
      if (side === 1) {
        lid *= 0.45;
        lift += 0.05;
        slant = -0.15;
      } else if (mood === "winking") lid = 1;
    }
    lid = Math.max(lid, blink);
    upper.rotation.set(
      LID_OPEN + (LID_SHUT - LID_OPEN) * Math.min(1, lid),
      0,
      slant * 0.9,
    );
    lower.rotation.set(
      -(LID_OPEN + (LID_SHUT - LID_OPEN) * Math.min(1, pose.cheek * 0.62)),
      0,
      Math.PI - slant * 0.4,
    );

    const thick = this.features.brow * (1 + far * 0.3);
    const top = EYE_Y + r * size;
    brow.position.set(EYE_X * side, top + 0.035 + lift - lid * 0.05, 0.43);
    brow.rotation.set(-0.35, 0, Math.PI / 2 + slant * 1.1);
    brow.scaling.set(thick, 1, thick);
  }

  dispose(): void {
    for (const eye of this.eyes) {
      eye.brow.dispose();
      eye.white.dispose(); // takes the pupil, glint and lids with it
    }
    this.mouths.forEach((m) => m.dispose());
  }
}
