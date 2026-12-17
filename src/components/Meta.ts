import type { PickupKind } from "../config/Pickups";

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface Identity {
  name: string;
  color: Rgb;
  css: string;
  index: number;
  /** Team index in team modes; null in free-for-all. */
  team: number | null;
}

export interface Pickup {
  kind: PickupKind;
  radius: number;
  life: number;
  ring: number;
}

export interface Bumper {
  radius: number;
  power: number;
  ring: number;
}
