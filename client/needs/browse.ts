import { browseInReach, type Mouth } from '@terrain/shared/movement/browse-in-reach.ts';
import { leafFor } from '@terrain/shared/movement/leaf-in-reach.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import type { Food } from '@terrain/shared/protocol/messages.ts';
import { boughOf } from '@terrain/shared/world/boughs.ts';
import { BROWSE_SOURCES, leafyPlant } from '@terrain/shared/world/browse.ts';

/** Whether there is grass or leaves in reach that is not eaten bare. `bites` holds what is left where some is gone. */
export function canBrowse(you: Place, mouth: Mouth, bites: ReadonlyMap<string, number>): boolean {
  return BROWSE_SOURCES.some(
    (of) => browseInReach(of, you, mouth, (at) => bites.get(`${of} ${at}`) !== 0) !== undefined,
  );
}

/** The leaf that your creature's mouth goes to. Nothing for grass, which it lowers its head for. */
export function leavesAt(
  { of, at }: NonNullable<Food['browsing']>,
  place: Place,
  mouth: Pick<Mouth, 'ahead' | 'top'>,
) {
  if (of === 'grass') return undefined;
  const plants = [leafyPlant(of, at), of === 'tree' ? boughOf(at) : undefined];
  const [leaf] = plants
    .flatMap((plant) => (plant && leafFor(plant, place, mouth)) || [])
    .sort((a, b) => Number(b.inReach) - Number(a.inReach) || a.off - b.off);
  return leaf && { x: leaf.x, z: leaf.z, up: leaf.up, stays: true };
}
