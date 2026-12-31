import { mix, smooth } from '../numbers.ts';
import { returning, sweep } from './stroke.ts';
import type { Way } from './way.ts';

/** Legs shorter than this for the width of the back can only reach out to its sides. The first creature has 1.2. */
const SHORT = 1.05;
const PUSHES = 0.4;
/** How far ahead and behind the leg goes, in radians from straight out to the side. */
const AHEAD = 0.75;
const BEHIND = -0.95;

/** Like a turtle: oars out to both sides, broad as they push back, and edge-on and a little higher as they come ahead. */
export const rowing: Way = {
  suits: ({ high }) => high < SHORT,
  often: 1.3,
  // From the back to the front, one after another.
  clock: ({ pair, pairs, side }, strokes) =>
    strokes - (0.5 * pair) / pairs + (side === 'left' ? 0 : 0.5),
  pushes: PUSHES,
  limb(_, now) {
    const angle = mix(AHEAD, BEHIND, sweep(now, PUSHES));
    const back = returning(now, PUSHES);
    const far = mix(0.95, 0.75, back);
    const broad = smooth(-0.12, 0.06, now) * (1 - smooth(PUSHES - 0.04, PUSHES + 0.15, now));
    return {
      foot: { x: Math.cos(angle) * far, y: mix(-0.3, -0.12, back), z: Math.sin(angle) * far },
      knee: { x: 0, y: 1.2, z: 0 },
      toes: 1.5 * Math.max(broad, smooth(0.88, 1, now)),
    };
  },
  body: {
    nose: 0.05,
    waves: 0.2,
    surges: { times: 2, takes: PUSHES, far: 0.025 },
    rises: 0.03,
    turns: 0.09,
    rolls: 0.1,
  },
};
