import { add, type Point } from '@terrain/shared/movement/point.ts';

export const minus = (a: Point, b: Point) => add(a, b, -1);
export const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y + a.z * b.z;
export const size = (a: Point) => Math.hypot(a.x, a.y, a.z);
export const unit = (a: Point): Point => {
  const length = size(a) || 1;
  return { x: a.x / length, y: a.y / length, z: a.z / length };
};
