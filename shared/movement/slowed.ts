import type { Pace } from './walk.ts';

/**
 * A change in how much of its speed a creature keeps, from hunger or thirst. It holds from a step that is still to come,
 * so that the server and the device take every step at the same pace.
 */
export interface Slowing {
  /** Share of its speed from step `from` on. */
  share: number;
  /** And before that step. */
  before: number;
  from: number;
}

export const UNSLOWED: Slowing = { share: 1, before: 1, from: 0 };

/** The pace at which a creature takes this step, on land and in water. */
export function paceAt(pace: Pace, { share, before, from }: Slowing, step: number): Pace {
  const kept = step >= from ? share : before;
  const { walkMetresPerSecond, runMetresPerSecond, swimming } = pace;
  return {
    ...pace,
    walkMetresPerSecond: walkMetresPerSecond * kept,
    runMetresPerSecond: runMetresPerSecond * kept,
    ...(swimming && {
      swimming: { ...swimming, metresPerSecond: swimming.metresPerSecond * kept },
    }),
  };
}
