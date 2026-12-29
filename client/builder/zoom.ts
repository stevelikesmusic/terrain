import { clamp } from '@terrain/shared/movement/point.ts';
import type { Spot } from './grips.ts';

/** The part of the window that no buttons cover, in pixels. */
export interface Free {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * How closely the creature is looked at. It works like a magnifying glass over the picture, so the camera never gets
 * inside the body: what would be at x is at `times * x + right`.
 */
export interface Zoom {
  times: number;
  right: number;
  down: number;
}

/** All of the creature is in view. */
export const WHOLE: Zoom = { times: 1, right: 0, down: 0 };
export const CLOSEST = 4;
/** Any farther, and the dots would cover a creature on a phone. */
export const FARTHEST = 0.7;

/** Looks this many times closer at a spot, which stays where it is, or moves by as much as the fingers there did. */
export function zoomed(
  from: Zoom,
  by: number,
  at: Spot,
  free: Free,
  moved: Spot = { x: 0, y: 0 },
): Zoom {
  const wish = clamp(from.times * by, FARTHEST, CLOSEST);
  // Rounding must not leave it a hair closer than whole. Even a slow pinch moves it by far more than this.
  const times = Math.abs(wish - 1) < 1e-9 ? 1 : wish;
  const share = times / from.times;
  const right = at.x - (at.x - from.right) * share + moved.x;
  const down = at.y - (at.y - from.down) * share + moved.y;
  return {
    times,
    right: within(right, times, free.left, free.width),
    down: within(down, times, free.top, free.height),
  };
}

/** Keeps the free part of the window covered by what was in view there, or that in its middle if it is smaller. */
function within(shift: number, times: number, start: number, length: number) {
  if (times <= 1) return (start + length / 2) * (1 - times);
  return clamp(shift, (start + length) * (1 - times), start * (1 - times));
}
