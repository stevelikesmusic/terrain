export interface Point {
  x: number;
  y: number;
  z: number;
}

export const add = (a: Point, b: Point, times = 1): Point => ({
  x: a.x + b.x * times,
  y: a.y + b.y * times,
  z: a.z + b.z * times,
});
export const minus = (a: Point, b: Point) => add(a, b, -1);
export const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y + a.z * b.z;
export const size = (a: Point) => Math.hypot(a.x, a.y, a.z);
export const unit = (a: Point): Point => {
  const length = size(a) || 1;
  return { x: a.x / length, y: a.y / length, z: a.z / length };
};
export const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));
