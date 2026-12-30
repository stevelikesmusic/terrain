import { add, clamp, type Point } from '@terrain/shared/movement/point.ts';

export const minus = (a: Point, b: Point) => add(a, b, -1);
export const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y + a.z * b.z;
// Much faster than Math.hypot, which guards against numbers far larger than any body.
export const size = (a: Point) => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
export const unit = (a: Point): Point => {
  const length = size(a) || 1;
  return { x: a.x / length, y: a.y / length, z: a.z / length };
};
export const cross = (a: Point, b: Point): Point => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
export const mixPoints = (a: Point, b: Point, share: number) => add(a, minus(b, a), share);
/** From 0 to 1, without a corner at either end. */
export const smoothly = (x: number) => {
  const share = clamp(x, 0, 1);
  return share * share * (3 - 2 * share);
};
