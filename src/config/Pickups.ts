export type PickupKind = "heal" | "shield" | "spikes" | "heavy" | "haste";

export interface PickupDef {
  kind: PickupKind;
  label: string;
  icon: string;
  /** Linear RGB in [0, 1]. */
  color: [number, number, number];
  weight: number;
}

export const PICKUPS: Record<PickupKind, PickupDef> = {
  heal: {
    kind: "heal",
    label: "Heal",
    icon: "❤️",
    color: [0.25, 1, 0.45],
    weight: 30,
  },
  shield: {
    kind: "shield",
    label: "Shield",
    icon: "🔰",
    color: [0.3, 0.75, 1],
    weight: 20,
  },
  spikes: {
    kind: "spikes",
    label: "Spikes",
    icon: "🦔",
    color: [1, 0.35, 0.3],
    weight: 20,
  },
  heavy: {
    kind: "heavy",
    label: "Heavy",
    icon: "🏋️",
    color: [0.85, 0.6, 1],
    weight: 15,
  },
  haste: {
    kind: "haste",
    label: "Haste",
    icon: "⚡",
    color: [1, 0.85, 0.2],
    weight: 15,
  },
};

export const PICKUP_KINDS = Object.keys(PICKUPS) as PickupKind[];
