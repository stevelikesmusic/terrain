import { browseInReach, type Mouth } from '@terrain/shared/movement/browse-in-reach.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import type { Food } from '@terrain/shared/protocol/messages.ts';
import { BROWSE_SOURCES, browseSpot } from '@terrain/shared/world/browse.ts';

/** How high a low plant's leaves are, for each metre that they come out from its middle. */
const LOW_LEAVES = { shrub: 0.6, fern: 0.5 };
/** A head aims no higher than this share of what the body reaches, so that nothing seems too high and drops. */
const SURE = 0.75;

/** Whether there is grass or leaves in reach that is not eaten bare. `bites` holds what is left where some is gone. */
export function canBrowse(you: Place, mouth: Mouth, bites: ReadonlyMap<string, number>): boolean {
  return BROWSE_SOURCES.some(
    (of) => browseInReach(of, you, mouth, (at) => bites.get(`${of} ${at}`) !== 0) !== undefined,
  );
}

/** The leaves that your creature's mouth goes to, ahead of it. Nothing for grass, which it lowers its head for. */
export function leavesAt(
  { of, at }: NonNullable<Food['browsing']>,
  { x, z, heading }: Place,
  { metres, top }: Mouth,
) {
  const spot = of === 'grass' ? undefined : browseSpot(of, at);
  if (!spot || of === 'grass') return undefined;
  const high = of === 'tree' || of === 'sapling' ? spot.low : spot.out * LOW_LEAVES[of];
  return {
    x: x + Math.sin(heading) * metres,
    z: z + Math.cos(heading) * metres,
    up: Math.min(high, top * SURE),
  };
}
