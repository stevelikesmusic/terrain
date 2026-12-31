import { mix, smooth } from '../numbers.ts';
import { folded } from './folded.ts';
import type { Way } from './way.ts';

/** Rear legs this much longer than the front ones do all the work. */
const LONG_REAR = 1.4;
/** Shares of a stroke: the kick, and until when it glides. Then it draws its legs up again. */
const KICKS = 0.2;
const GLIDES_UNTIL = 0.65;

/** Where a foot is drawn up, where it sweeps out, and where it trails. */
const DRAWN = { x: 0.3, y: -0.3, z: -0.02 };
const OUT = { x: 1.35, y: -0.15, z: -0.4 };
const TRAILS = { x: 0.02, y: -0.08, z: -0.98 };

/** Both rear legs at once: a quick kick out and back, a long glide with the legs together, and slowly up again. */
export const frogKick: Way = {
  suits: ({ pairs, rear }) => pairs === 1 || rear > LONG_REAR,
  often: 1,
  clock: (_, strokes) => strokes,
  pushes: KICKS,
  limb(leg, now) {
    // Against the chest and the belly, below the ones that kick.
    if (leg.pair > 0) return folded(leg, 2);
    const isKicking = now < KICKS;
    const kicked = isKicking ? smooth(0, KICKS, now) : 1 - smooth(GLIDES_UNTIL, 1, now);
    // Out in an arc, but straight back up between the knees.
    const arc = isKicking ? 2 * kicked * (1 - kicked) : 0;
    const along = (of: 'x' | 'y' | 'z') =>
      mix(DRAWN[of], TRAILS[of], kicked) + arc * (OUT[of] - (DRAWN[of] + TRAILS[of]) / 2);
    return {
      foot: { x: along('x'), y: along('y'), z: along('z') },
      knee: { x: 2.5, y: 0.4, z: leg.free },
      toes: mix(1.2, 2.8, kicked),
    };
  },
  body: {
    nose: 0.08,
    waves: 0.1,
    surges: { times: 1, takes: KICKS + 0.1, far: 0.035 },
    rises: 0.08,
    turns: 0,
    rolls: 0,
  },
};
