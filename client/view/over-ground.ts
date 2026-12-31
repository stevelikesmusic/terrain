import type { Point } from '@terrain/shared/movement/point.ts';

/** How many places on the way are looked at. */
const LOOKS = 12;

/**
 * How high an eye above this place has to be for a straight view of `at`: the line between them stays above the ground,
 * more so the closer it is to the eye, where it keeps this many metres.
 */
export function heightToSee(
  at: Point,
  eye: { x: number; z: number },
  groundAt: (x: number, z: number) => { height: number },
  metres: number,
): number {
  let height = Number.NEGATIVE_INFINITY;
  for (let look = 1; look <= LOOKS; look++) {
    const share = look / LOOKS;
    const ground = groundAt(at.x + (eye.x - at.x) * share, at.z + (eye.z - at.z) * share).height;
    height = Math.max(height, at.y + (ground - at.y) / share + metres);
  }
  return height;
}
