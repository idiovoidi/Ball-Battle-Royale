import type { Vec2 } from "../core/Vec2";

export interface Transform {
  pos: Vec2;
  /** Height of the ball's bottom above the arena surface. */
  y: number;
  vy: number;
  /** Facing angle in radians; direction = (cos, sin). */
  facing: number;
  grounded: boolean;
  hopTimer: number;
}

export interface Body {
  vel: Vec2;
  radius: number;
  mass: number;
  baseRadius: number;
  baseMass: number;
  maxSpeed: number;
  accel: number;
}

/** Movement intent written by AI tactics, consumed by MovementSystem. */
export interface Mover {
  dir: Vec2;
  throttle: number;
  /** Desired facing; null = face along velocity. */
  face: number | null;
}

/** Present while a ball is tumbling off the arena. */
export interface Falling {
  t: number;
}
