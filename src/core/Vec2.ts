/** 2D vector on the arena plane. `z` maps to world Z (Y is height). */
export interface Vec2 {
  x: number;
  z: number;
}

export const vec = (x = 0, z = 0): Vec2 => ({ x, z });
export const clone = (a: Vec2): Vec2 => ({ x: a.x, z: a.z });
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, z: a.z + b.z });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, z: a.z - b.z });
export const scale = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, z: a.z * s });
export const addScaled = (a: Vec2, b: Vec2, s: number): Vec2 => ({
  x: a.x + b.x * s,
  z: a.z + b.z * s,
});
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.z * b.z;
export const lenSq = (a: Vec2): number => a.x * a.x + a.z * a.z;
export const len = (a: Vec2): number => Math.sqrt(a.x * a.x + a.z * a.z);
export const dist = (a: Vec2, b: Vec2): number =>
  Math.hypot(a.x - b.x, a.z - b.z);
export const perp = (a: Vec2): Vec2 => ({ x: -a.z, z: a.x });
export const fromAngle = (angle: number): Vec2 => ({
  x: Math.cos(angle),
  z: Math.sin(angle),
});
export const angleOf = (a: Vec2): number => Math.atan2(a.z, a.x);

export function normalize(a: Vec2): Vec2 {
  const l = len(a);
  return l < 1e-6 ? { x: 0, z: 0 } : { x: a.x / l, z: a.z / l };
}

export function clampLength(a: Vec2, max: number): Vec2 {
  const l = len(a);
  return l > max && l > 0 ? scale(a, max / l) : a;
}

export function lerp(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
}

export function rotate(a: Vec2, angle: number): Vec2 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: a.x * c - a.z * s, z: a.x * s + a.z * c };
}

/** Shortest signed difference between two angles, in [-PI, PI]. */
export function angleDiff(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export const isFiniteVec = (a: Vec2): boolean =>
  Number.isFinite(a.x) && Number.isFinite(a.z);

export const clamp = (v: number, min: number, max: number): number =>
  v < min ? min : v > max ? max : v;

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

export const lerpNum = (a: number, b: number, t: number): number =>
  a + (b - a) * t;
