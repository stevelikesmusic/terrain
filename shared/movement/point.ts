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
export const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));
