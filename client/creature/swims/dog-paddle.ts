import { mix } from '../numbers.ts';
import { returning, sweep } from './stroke.ts';
import type { Swimmer, Way } from './way.ts';

const PUSHES = 0.35;
/**
 * How far ahead a foot reaches and how far behind it ends, in radians from straight down, and how long the leg is as it
 * pushes, as a share of its length. The front legs do the work, far ahead under the surface. The rear ones only tread
 * under the body: stretched out behind, they would look like a stride. The more a pair is to the front, the further ahead it
 * goes all the time, so that it never gets into the one behind it.
 */
const REACHES = {
  front: { ahead: 1.3, behind: -0.4, long: 0.95 },
  rear: { ahead: 0.48, behind: -0.45, long: 0.82 },
};
/** How long a leg is when it is folded on its way ahead. */
const FOLDED = 0.42;
/** How far out to the side a leg goes, in radians, and how much further out its foot always is, in leg lengths. */
const ASIDE = 0.45;
const OUT = 0.18;
const MIDDLE = { ahead: 0.75, behind: -0.36, long: 0.86 };
/** Otherwise the pairs go one after another, at most this much of a stroke apart. */
const RIPPLE = 0.12;
/** The rear legs go this much slower, so that front and rear are never in step for long, if two pairs have room for that. */
const REAR_OFTEN = 0.8;

/** Where legs are close together, the front ones go back less far, and all fold up less, to stay out of the next. */
const CLOSE = { behind: -0.1, folded: 0.54 };

function reachOf({ pair, pairs, free }: Swimmer) {
  const folds = mix(CLOSE.folded, FOLDED, free);
  if (pair === 0) return { ...REACHES.rear, folds };
  if (pair < pairs - 1) return { ...MIDDLE, folds };
  const { front } = REACHES;
  return { ...front, behind: mix(CLOSE.behind, front.behind, free), folds };
}

/** Tall ovals under a raised nose: far ahead, down and back with a long leg, then forward again folded up tight. */
export const dogPaddle: Way = {
  suits: () => true,
  often: 1.6,
  clock({ pair, pairs, side, free }, strokes) {
    const turn = side === 'left' ? 0 : 0.5;
    if (pairs === 2 && free === 1)
      return strokes * (pair === 0 ? REAR_OFTEN : 1) + pair * 0.3 + turn;
    return strokes - pair * RIPPLE * free + turn;
  },
  pushes: PUSHES,
  limb(leg, now) {
    const { ahead, behind, long: pushing, folds } = reachOf(leg);
    const angle = mix(ahead, behind, sweep(now, PUSHES));
    const folded = returning(now, PUSHES);
    const long = mix(pushing, folds, folded);
    const down = Math.cos(angle) * long;
    return {
      foot: {
        x: down * Math.sin(ASIDE) + OUT,
        y: -down * Math.cos(ASIDE),
        z: Math.sin(angle) * long,
      },
      knee: { x: 0.4, y: 0.2, z: 0 },
      // As the leg swings back and folds, its toes trail behind it.
      toes: 0.3 + 0.7 * sweep(now, PUSHES) + 0.9 * folded,
    };
  },
  body: {
    nose: 0.36,
    waves: 0.4,
    surges: { times: 2, takes: PUSHES, far: 0.02 },
    rises: 0.03,
    turns: 0.03,
    rolls: 0.05,
  },
};
