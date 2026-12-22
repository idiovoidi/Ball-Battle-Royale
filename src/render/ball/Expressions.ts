import type { ArchetypeId } from "../../config/Archetypes";
import type { Mood } from "../../feelings/Feeling";

export type MouthId =
  | "flat"
  | "smile"
  | "frown"
  | "wavy"
  | "smirk"
  | "gasp"
  | "laugh"
  | "teeth";

/** A face pose. Numbers blend smoothly from one mood to the next. */
export interface Expression {
  mouth: MouthId;
  mouthW: number;
  mouthH: number;
  /** Upper lid: 0 wide open, 1 shut. */
  lid: number;
  /** Lid and brow slant: positive angry, negative worried. */
  slant: number;
  /** Lower lid: 0 relaxed, 1 pushed all the way up. */
  cheek: number;
  /** Eye size. */
  wide: number;
  pupil: number;
  browLift: number;
}

const pose = (
  mouth: MouthId,
  p: Partial<Omit<Expression, "mouth">> = {},
): Expression => ({
  mouth,
  mouthW: 1,
  mouthH: 1,
  lid: 0.12,
  slant: 0,
  cheek: 0,
  wide: 1,
  pupil: 1,
  browLift: 0,
  ...p,
});

export const EXPRESSIONS: Record<Exclude<Mood, "focused">, Expression> = {
  angry: pose("frown", {
    lid: 0.27,
    slant: 0.5,
    pupil: 0.8,
    browLift: -0.05,
    mouthW: 1.1,
  }),
  determined: pose("teeth", {
    lid: 0.2,
    slant: 0.38,
    cheek: 0.2,
    pupil: 0.85,
    browLift: -0.04,
    mouthW: 0.8,
    mouthH: 0.8,
  }),
  roaring: pose("laugh", {
    lid: 0.14,
    slant: 0.55,
    pupil: 0.65,
    browLift: -0.03,
    mouthH: 1.25,
  }),
  strained: pose("teeth", {
    lid: 0.62,
    slant: 0.35,
    cheek: 0.55,
    pupil: 0.8,
    mouthW: 1.15,
  }),
  happy: pose("smile", { cheek: 0.3, browLift: 0.03, pupil: 1.1 }),
  cheering: pose("laugh", {
    lid: 0,
    cheek: 0.5,
    browLift: 0.06,
    pupil: 1.1,
  }),
  gloating: pose("laugh", {
    lid: 0.3,
    slant: 0.28,
    cheek: 0.3,
    pupil: 0.9,
    mouthW: 1.2,
  }),
  proud: pose("smile", { lid: 0.62, cheek: 0.15, browLift: 0.06 }),
  smug: pose("smirk", { lid: 0.48, slant: 0.08, browLift: 0.02 }),
  scheming: pose("smirk", { lid: 0.34, slant: 0.2, cheek: 0.22 }),
  eager: pose("laugh", {
    lid: 0,
    wide: 1.08,
    pupil: 1.45,
    browLift: 0.05,
    mouthW: 0.75,
    mouthH: 0.7,
  }),
  curious: pose("gasp", {
    lid: 0,
    wide: 1.04,
    pupil: 1.2,
    browLift: 0.05,
    mouthW: 0.45,
    mouthH: 0.45,
  }),
  shocked: pose("gasp", {
    lid: 0,
    wide: 1.2,
    pupil: 0.55,
    slant: -0.2,
    browLift: 0.1,
  }),
  scared: pose("wavy", {
    lid: 0,
    wide: 1.14,
    pupil: 0.6,
    slant: -0.42,
    browLift: 0.06,
  }),
  terrified: pose("gasp", {
    lid: 0,
    wide: 1.28,
    pupil: 0.42,
    slant: -0.5,
    browLift: 0.1,
    mouthW: 1.35,
    mouthH: 1.7,
  }),
  hurt: pose("teeth", {
    lid: 0.85,
    slant: 0.4,
    cheek: 0.65,
    mouthH: 0.9,
  }),
  dizzy: pose("wavy", { lid: 0.1, pupil: 0.65, browLift: 0.04, mouthW: 1.2 }),
  relieved: pose("gasp", {
    lid: 0.95,
    slant: -0.25,
    browLift: 0.05,
    mouthW: 0.6,
    mouthH: 0.45,
  }),
  sad: pose("frown", {
    lid: 0.4,
    slant: -0.5,
    pupil: 1.2,
    browLift: 0.02,
  }),
  sulky: pose("frown", {
    lid: 0.52,
    slant: 0.12,
    pupil: 0.95,
    mouthW: 0.75,
    mouthH: 1.2,
  }),
  sheepish: pose("teeth", {
    lid: 0.05,
    slant: -0.32,
    cheek: 0.25,
    pupil: 0.75,
    browLift: 0.05,
    mouthH: 0.65,
  }),
  weary: pose("gasp", {
    lid: 0.55,
    slant: -0.22,
    mouthW: 0.7,
    mouthH: 0.55,
  }),
  winking: pose("smirk", { cheek: 0.2, browLift: 0.03, mouthW: 1.1 }),
};

/** The face each archetype wears when nothing is going on. */
export const RESTING: Record<ArchetypeId, Expression> = {
  brawler: pose("frown", { lid: 0.18, slant: 0.32, browLift: -0.03 }),
  tactician: pose("flat", { lid: 0.27, slant: 0.05, mouthW: 0.7 }),
  survivor: pose("wavy", {
    lid: 0,
    slant: -0.25,
    wide: 1.06,
    pupil: 0.85,
    mouthW: 0.8,
  }),
  scavenger: pose("smile", { lid: 0, pupil: 1.2, browLift: 0.03 }),
  bully: pose("smirk", { lid: 0.28, slant: 0.26 }),
  avenger: pose("flat", { lid: 0.26, slant: 0.42, browLift: -0.03 }),
  juggernaut: pose("flat", { lid: 0.42, mouthW: 1.2 }),
  wildcard: pose("wavy", { lid: 0.05, pupil: 1.05, browLift: 0.04 }),
};

/** Small lasting differences in build, so a face says who it belongs to. */
export interface Features {
  /** Left and right eye size. */
  eyes: [number, number];
  /** Brow thickness; 0 leaves it off. */
  brow: number;
}

export const FEATURES: Record<ArchetypeId, Features> = {
  brawler: { eyes: [0.95, 0.95], brow: 1.5 },
  tactician: { eyes: [1, 1], brow: 0.8 },
  survivor: { eyes: [1.12, 1.12], brow: 0.7 },
  scavenger: { eyes: [1.1, 1.1], brow: 0.8 },
  bully: { eyes: [0.95, 0.95], brow: 1.25 },
  avenger: { eyes: [1, 1], brow: 1.15 },
  juggernaut: { eyes: [0.86, 0.86], brow: 1.7 },
  wildcard: { eyes: [1.22, 0.86], brow: 1 },
};

export function expressionFor(mood: Mood, archetype: ArchetypeId): Expression {
  return mood === "focused" ? RESTING[archetype] : EXPRESSIONS[mood];
}
