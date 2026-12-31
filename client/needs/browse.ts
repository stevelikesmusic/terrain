import { isAhead } from '@terrain/shared/movement/ahead.ts';
import { browseInReach, type Mouth } from '@terrain/shared/movement/browse-in-reach.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import type { Food } from '@terrain/shared/protocol/messages.ts';
import { boughOf } from '@terrain/shared/world/boughs.ts';
import { BROWSE_SOURCES, browseSpot } from '@terrain/shared/world/browse.ts';

/** How high a low plant's leaves are, for each metre that they come out from its middle. */
const LOW_LEAVES = { shrub: 0.6, fern: 0.5 };
/** A head aims this far into the leaves of a tree, above the lowest of them, in metres. */
const INTO = 0.3;

/** Whether the creature faces the low branch of this tree, with its mouth at it. */
function boughAhead(at: number, { x, z, heading }: Place, metres: number) {
  const bough = boughOf(at);
  if (!bough) return undefined;
  const [dx, dz] = [bough.x - x, bough.z - z];
  const distance = Math.hypot(dx, dz);
  const facing = distance < bough.out || isAhead(heading, dx, dz, distance);
  return distance - bough.out <= metres && facing ? bough : undefined;
}

/** Whether there is grass or leaves in reach that is not eaten bare. `bites` holds what is left where some is gone. */
export function canBrowse(you: Place, mouth: Mouth, bites: ReadonlyMap<string, number>): boolean {
  return BROWSE_SOURCES.some(
    (of) => browseInReach(of, you, mouth, (at) => bites.get(`${of} ${at}`) !== 0) !== undefined,
  );
}

/** The leaves that your creature's mouth goes to, ahead of it. Nothing for grass, which it lowers its head for. */
export function leavesAt(
  { of, at }: NonNullable<Food['browsing']>,
  place: Place,
  { metres }: Pick<Mouth, 'metres'> & Partial<Mouth>,
) {
  const { x, z, heading } = place;
  const bough = of === 'tree' ? boughAhead(at, place, metres) : undefined;
  const spot = of === 'grass' ? undefined : browseSpot(of, at);
  if (!spot || of === 'grass') return undefined;
  const high =
    of === 'tree' || of === 'sapling' ? (bough ?? spot).low + INTO : spot.out * LOW_LEAVES[of];
  return {
    x: x + Math.sin(heading) * metres,
    z: z + Math.cos(heading) * metres,
    up: high,
    stays: true,
  };
}
