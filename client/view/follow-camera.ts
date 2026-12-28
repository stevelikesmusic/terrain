import type { Place } from '@terrain/shared/movement/walk.ts';

interface Point {
  x: number;
  y: number;
  z: number;
}

export class FollowCamera {
  /** The heading that the camera looks along. */
  readonly looking = 0;
  turn(_seconds: number, _look: { right: number; up: number }, _walking: number | undefined) {}
  behind(
    _place: Place,
    _groundAt: (x: number, z: number) => { height: number },
  ): { from: Point; at: Point } {
    return { from: { x: 0, y: 0, z: 0 }, at: { x: 0, y: 0, z: 0 } };
  }
}
