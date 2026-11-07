import {
  add,
  len,
  normalize,
  perp,
  scale,
  sub,
  type Vec2,
} from "../../core/Vec2";

/** Inward push that grows as `pos` approaches (or passes) the safe edge. */
export function edgeAvoidance(
  pos: Vec2,
  safeRadius: number,
  comfort: number,
): Vec2 {
  const d = len(pos);
  if (d < 1e-3) return { x: 0, z: 0 };
  const edge = safeRadius - d;
  if (edge > comfort) return { x: 0, z: 0 };
  const strength = 1 - edge / comfort;
  return scale(pos, -strength / d);
}

export function seek(from: Vec2, to: Vec2): Vec2 {
  return normalize(sub(to, from));
}

/** Direction that circles `center` at `radius`, in the given rotational sense. */
export function orbit(
  pos: Vec2,
  center: Vec2,
  radius: number,
  side: 1 | -1,
): Vec2 {
  const offset = sub(pos, center);
  const d = len(offset);
  if (d < 1e-3) return { x: side, z: 0 };
  const radial = scale(offset, 1 / d);
  const tangent = scale(perp(radial), side);
  const correction = scale(radial, (radius - d) * 0.6);
  return normalize(add(tangent, correction));
}

/** Weighted sum of steering vectors, normalised. */
export function blend(...parts: [Vec2, number][]): Vec2 {
  let x = 0;
  let z = 0;
  for (const [v, w] of parts) {
    x += v.x * w;
    z += v.z * w;
  }
  return normalize({ x, z });
}
