import type { Gait } from './gait.ts';

/** How long a tail it takes to balance a hop, and how thick a thigh to push it off, as shares of the legs. */
const LONG_TAIL = 1.7;
const STRONG_THIGH = 0.2;

/** Two strong legs together, with a long tail behind to balance them: one high leap after another. */
export const hop: Gait = {
  suits: ({ pairs, tail, thigh }) => pairs === 1 && tail > LONG_TAIL && thigh > STRONG_THIGH,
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
