import { mix } from '../numbers.ts';
import { returning, sweep } from './stroke.ts';
import type { Way } from './way.ts';

const PUSHES = 0.35;
/** How far ahead a foot reaches and how far behind it ends, in radians from straight down, for the front and rear legs. */
const REACHES = { front: { ahead: 1.1, behind: -0.5 }, rear: { ahead: 0.8, behind: -0.6 } };
/** How long the leg is as it pushes, and folded on its way ahead, as shares of its length. */
const LONG = { pushing: 0.95, folded: 0.42 };
/** How far out to the side it goes, in radians. */
const ASIDE = 0.45;
/** The rear legs go this much slower, so that front and rear are never in step for long. */
const REAR_OFTEN = 0.8;

/** Tall ovals under a raised nose: far ahead, down and back with a long leg, then forward again folded up tight. */
export const dogPaddle: Way = {
  suits: () => true,
  often: 1.6,
  clock: ({ pair, side }, strokes) =>
    strokes * (pair === 0 ? REAR_OFTEN : 1) + pair * 0.3 + (side === 'left' ? 0 : 0.5),
  pushes: PUSHES,
  limb({ pair }, now) {
    const { ahead, behind } = REACHES[pair === 0 ? 'rear' : 'front'];
    const angle = mix(ahead, behind, sweep(now, PUSHES));
    const folded = returning(now, PUSHES);
    const long = mix(LONG.pushing, LONG.folded, folded);
    const down = Math.cos(angle) * long;
    return {
      foot: {
        x: down * Math.sin(ASIDE) + 0.06,
        y: -down * Math.cos(ASIDE),
        z: Math.sin(angle) * long,
      },
      knee: { x: 0.4, y: 0.2, z: 0 },
      // As the leg swings back and folds, its toes trail behind it.
      toes: 0.3 + 0.7 * sweep(now, PUSHES) + 0.9 * folded,
    };
  },
  body: {
    nose: 0.28,
    waves: 0.4,
    surges: { times: 2, takes: PUSHES, far: 0.02 },
    rises: 0.03,
    turns: 0.03,
    rolls: 0.05,
  },
};
