import type { Gait } from './gait.ts';
import { walk } from './walk.ts';

/** Four legs, of which opposite ones step together, and a level back that springs from one two to the other. */
export const trot: Gait = {
  suits: ({ pairs }) => pairs === 2,
  begins: walk.begins,
  moves: {
    rises: 0.085,
    sways: 0.05,
    rolls: 0.05,
    twists: 0.2,
    sags: 0.03,
    curls: 0,
    lifts: 0.27,
    leaps: 0,
    often: 1,
  },
  curl: () => 0,
};
