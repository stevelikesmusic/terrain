import type { Gait } from './gait.ts';

/** How every body on legs walks, and how those run that have no other way to, only quicker. */
export const walk: Gait = {
  suits: () => true,
  // Each leg takes turns with the one across from it and with its neighbors.
  begins: ({ begins }) => begins,
  moves: {
    rises: 0.055,
    sways: 0.14,
    rolls: 0.09,
    twists: 0.32,
    sags: 0.05,
    curls: 0,
    lifts: 0.22,
    leaps: 0,
    often: 1,
  },
  curl: () => 0,
};
