import { paceOfSize } from '../biology/age.ts';
import type { Pace } from './walk.ts';

/**
 * A creature that gets bigger. As with `Slowing`, its new size holds from a step that is still to come, so that the
 * server and the device take every step with the same body.
 */
export interface Growth {
  /** Share of its adult length from step `from` on. */
  size: number;
  /** And before that step. */
  before: number;
  from: number;
}

export const GROWN: Growth = { size: 1, before: 1, from: 0 };

/** How big the creature is when it takes this step. */
export const sizeAt = ({ size, before, from }: Growth, step: number) =>
  step >= from ? size : before;

/**
 * How a creature of this size gets about, given how it does once it is grown. It is the grown body made smaller. A baby
 * is drawn with a bigger head and feet, which makes a difference of only two centimetres to the ground that it takes up.
 */
export function paceAtSize(grown: Pace, share: number): Pace {
  const { walkMetresPerSecond, runMetresPerSecond, roomMetres, size, swimming } = grown;
  const pace = paceOfSize(share);
  return {
    ...grown,
    walkMetresPerSecond: walkMetresPerSecond * pace,
    runMetresPerSecond: runMetresPerSecond * pace,
    ...(roomMetres !== undefined && { roomMetres: roomMetres * share }),
    ...(size && {
      size: { behind: size.behind * share, ahead: size.ahead * share, room: size.room * share },
    }),
    ...(swimming && {
      swimming: {
        metresPerSecond: swimming.metresPerSecond * pace,
        draughtMetres: swimming.draughtMetres * share,
      },
    }),
  };
}
