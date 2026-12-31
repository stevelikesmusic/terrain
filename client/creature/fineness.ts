/**
 * How finely a body is drawn. The points around it are always a multiple of four, since the pattern is the same on both
 * sides, and needs one right on the back and one right under the belly to turn round at.
 * `far` is for bodies that are small on the screen, or part of a crowd.
 */
export type Detail = 'high' | 'low' | 'far';
export interface Fineness {
  /** Rings along each piece of the body, and points around it. */
  trunk: { tail: number; back: number; head: number; around: number };
  leg: { along: number; around: number };
  /** Rings that round off each end. */
  cap: number;
  eye: { along: number; around: number };
}
export const FINENESS: Record<Detail, Fineness> = {
  high: {
    trunk: { tail: 4, back: 6, head: 10, around: 44 },
    leg: { along: 7, around: 20 },
    cap: 9,
    eye: { along: 14, around: 20 },
  },
  low: {
    trunk: { tail: 2, back: 3, head: 7, around: 28 },
    leg: { along: 4, around: 12 },
    cap: 5,
    eye: { along: 8, around: 14 },
  },
  far: {
    trunk: { tail: 2, back: 2, head: 4, around: 16 },
    leg: { along: 2, around: 8 },
    cap: 3,
    eye: { along: 5, around: 8 },
  },
};
