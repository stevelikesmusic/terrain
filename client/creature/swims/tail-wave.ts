import { folded } from './folded.ts';
import { between } from './stroke.ts';
import type { Limb, Way } from './way.ts';

/** How long a tail has to be to push a body by itself, as a share of how wide its back is. The first creature has 0.86. */
const LONG_TAIL = 2;

const STEERS: Limb = {
  foot: { x: 0.8, y: -0.25, z: -0.3 },
  knee: { x: 1, y: 0.6, z: 0 },
  toes: 1.5,
};

/** Like a crocodile: a long tail does all the work, and the legs lie flat along the sides. They only steer. */
export const tailWave: Way = {
  suits: ({ tail }) => tail > LONG_TAIL,
  often: 0.45,
  clock: (leg, strokes) => strokes - leg.pair * 0.25 * leg.free + (leg.side === 'left' ? 0 : 0.5),
  pushes: 0.5,
  limb: (leg, _, steers) => between(folded(leg, 0.5), STEERS, Math.max(0, steers)),
  body: {
    nose: 0,
    waves: 1,
    surges: { times: 1, takes: 0.5, far: 0 },
    rises: 0,
    turns: 0,
    rolls: 0,
  },
};
