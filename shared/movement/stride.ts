import type { Design, PartOf, Segment } from '../design/format.ts';
import { legsFromRumpToHead, spineLength } from '../design/rules.ts';
import type { Tuning } from '../tuning/tuning.ts';

/**
 * How many metres an adult goes at a full run while each of its legs takes one step. All legs keep one rhythm, so there
 * is one number for the whole body. It is 0 when no leg reaches the ground, and the body slides on its belly.
 */
export function strideMetres(design: Design, { stride }: Pick<Tuning, 'stride'>): number {
  const { spine, parts } = design;
  const reaching = legsFromRumpToHead(parts)
    .map((leg) => ({ leg, ...reachOf(leg, spine) }))
    .filter(({ down, belly }) => down > belly);
  if (reaching.length === 0) return 0;

  const furthest = Math.max(...reaching.map(({ down }) => down));
  const walking = reaching
    .filter(({ down }) => down >= furthest * stride.leastReach)
    .map(({ leg }) => leg);
  const sweeps = walking.map((leg, i) => {
    const behind = walking[i - 1];
    const gap = behind ? ((leg.along - behind.along) / 100) * spineLength(spine) : Infinity;
    return Math.min(leg.length * stride.sweep, gap * stride.crowdedSweep);
  });
  return Math.min(...sweeps) / 1000 / stride.onGround;
}

/** How far down a leg and the belly beside it reach, from the middle of the back, in millimetres. */
function reachOf(leg: PartOf<'leg'>, spine: Segment[]) {
  let left = (leg.along / 100) * spineLength(spine);
  const beside = spine.find((segment) => {
    left -= segment.length;
    return left <= 0;
  }) as Segment;
  const belly = (beside.width * beside.depth) / 200;
  const hip = Math.cos((leg.around * Math.PI) / 180) * belly;
  return { down: Math.round(leg.length - hip), belly };
}
