import type { Gait } from './gait.ts';

/**
 * How long a tail it takes to balance a hop, as a share of the back that it balances: about twice what the first creature
 * has. Whatever its legs are like, a child sees a long tail behind two legs, and expects a hop.
 */
const LONG_TAIL = 0.7;

/** Two legs together, with a long tail behind to balance them: one high leap after another. */
export const hop: Gait = {
  suits: ({ pairs, tail }) => pairs === 1 && tail > LONG_TAIL,
  begins: () => 0,
  moves: {
    rises: 0.05,
    sways: 0,
    rolls: 0,
    twists: 0,
    sags: 0.06,
    curls: 0,
    lifts: 0.12,
    leaps: 0.34,
    often: 0.62,
  },
  curl: () => 0,
};
