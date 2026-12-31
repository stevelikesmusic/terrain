import type { Build, Gait } from './gait.ts';

/** When each foot comes down, as shares of the rhythm: the rear ones, then the front ones. */
const LANDS = {
  rear: { left: 0, right: 0.12 },
  front: { left: 0.42, right: 0.54 },
};
/** When its back is curled up most: in the air, just before its rear feet come down. */
const CURLED = 0.9;
/**
 * How long and high a body has to be for its width to gallop. Its back counts for more than its legs. The first creature
 * is at 1.87 and trots. With legs a quarter longer, or a back a little longer, it gets over this.
 */
const SLENDER = 1.97;
const LEGS_COUNT = 0.5;
/** A back up to this stiff bends as it should. The stiffest is as good as this much less slender. */
const BENDY = 0.45;
const STIFF_LOSS = 2;

/** Four legs under a long, soft back that curls up and stretches: a leap from the rear feet to the front ones, and on. */
export const gallop: Gait = {
  suits: (build) => build.pairs === 2 && slender(build) > SLENDER,
  begins: ({ pair, side }) => 1 - LANDS[pair === 0 ? 'rear' : 'front'][side],
  moves: {
    rises: 0.08,
    sways: 0.05,
    rolls: 0.05,
    twists: 0.12,
    sags: 0,
    curls: 0.36,
    lifts: 0.3,
    leaps: 0,
    often: 1,
  },
  curl: (now) => Math.cos((now - CURLED) * 2 * Math.PI),
};

const slender = ({ long, high, stiff }: Build) =>
  long + high * LEGS_COUNT - (Math.max(0, stiff - BENDY) / (1 - BENDY)) * STIFF_LOSS;
