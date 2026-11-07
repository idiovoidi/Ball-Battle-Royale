import type { World } from "../core/World";
import type { Abilities, Health, Stamina, Status } from "./Combat";
import type { Identity, Pickup, Bumper } from "./Meta";
import type { Brain, Personality } from "./Mind";
import type { Body, Falling, Mover, Transform } from "./Physics";

export * from "./Combat";
export * from "./Meta";
export * from "./Mind";
export * from "./Physics";

/** Registry of every component type, keyed by store name. */
export interface ComponentMap {
  transform: Transform;
  body: Body;
  mover: Mover;
  falling: Falling;
  health: Health;
  stamina: Stamina;
  abilities: Abilities;
  status: Status;
  personality: Personality;
  brain: Brain;
  identity: Identity;
  pickup: Pickup;
  bumper: Bumper;
}

export type GameWorld = World<ComponentMap>;
