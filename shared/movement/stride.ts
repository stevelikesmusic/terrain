import type { Design } from '../design/format.ts';
import { legsFromRumpToHead, spineLength } from '../design/rules.ts';
import type { Tuning } from '../tuning/tuning.ts';
import { clamp } from './point.ts';
import { stanceOf } from './stance.ts';

/**
 * How many metres an adult goes at a full run while each of its legs takes one step. All legs keep one rhythm, so there
 * is one number for the whole body. It is 0 when the body lies down and slides on its belly.
 *
 * The longest legs set it. Shorter ones touch the ground for less of the time. No small change to a design makes it
 * jump: whatever starts to matter, such as a leg that has just grown long enough to walk, matters only a little at first.
 */
export function strideMetres(design: Design, { stride }: Pick<Tuning, 'stride'>): number {
  const stance = stanceOf(design);
  if (stance.carriedBy === 'belly') return 0;
  const legs = legsFromRumpToHead(design.parts).map(({ id, along, length }) => ({
    along: ((along / 100) * spineLength(design.spine)) / 1000,
    reach: (length / 1000) * (stance.reach.get(id) as number),
  }));
  const longest = Math.max(...legs.map(({ reach }) => reach));
  const walks = (reach: number) =>
    clamp((reach / longest - stride.leastReach) / (1 - stride.leastReach), 0, 1);

  let sweep = longest * stride.sweep;
  legs.forEach((leg, i) => {
    for (const other of legs.slice(i + 1)) {
      const room = (other.along - leg.along) * stride.crowdedSweep;
      sweep = Math.min(sweep, room / Math.min(walks(leg.reach), walks(other.reach)));
    }
  });
  return sweep / stride.onGround;
}
