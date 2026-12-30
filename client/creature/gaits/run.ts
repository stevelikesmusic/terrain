import type { Gait } from './gait.ts';
import { walk } from './walk.ts';

/** Two legs in turn, with a short flight from one to the other. */
export const run: Gait = {
  suits: ({ pairs }) => pairs === 1,
  begins: walk.begins,
  moves: {
    rises: 0.06,
    sways: 0.07,
    rolls: 0.07,
    twists: 0.3,
    sags: 0.03,
    curls: 0,
    lifts: 0.3,
    leaps: 0.07,
    often: 1,
  },
  curl: () => 0,
};
