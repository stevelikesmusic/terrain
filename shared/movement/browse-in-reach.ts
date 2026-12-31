import {
  type BrowseSource,
  type BrowseSpot,
  browseNear,
  GRASS_METRES,
  grassAt,
  grassSquare,
} from '../world/browse.ts';
import { isAhead } from './ahead.ts';
import type { Place } from './walk.ts';

/** How far a creature's mouth goes: ahead of its middle, and above the ground. In metres. */
export interface Mouth {
  metres: number;
  top: number;
}

/** Nearer than this to its middle a creature stands over it, and needn't face it. */
const UNDERFOOT = 0.75;
/** No leaves come further from the middle of their plant than this. */
const FURTHEST_OUT = 3;

function squaresNear({ x, z }: Place, metres: number): BrowseSpot[] {
  const found: BrowseSpot[] = [];
  for (let east = x - metres; east <= x + metres + GRASS_METRES; east += GRASS_METRES)
    for (let south = z - metres; south <= z + metres + GRASS_METRES; south += GRASS_METRES) {
      const square = grassAt(grassSquare(east, south));
      if (square) found.push(square);
    }
  return found;
}

/**
 * The number of the nearest place of this source that a creature here gets its mouth to: in front of it, near enough,
 * with leaves no higher than it reaches. The server asks before it lets it eat, and the device to say that it can.
 */
export function browseInReach(
  of: BrowseSource,
  place: Place,
  { metres, top }: Mouth,
  isLeft: (at: number) => boolean,
): number | undefined {
  const { x, z, heading } = place;
  const spots =
    of === 'grass' ? squaresNear(place, metres) : browseNear(of, x, z, metres + FURTHEST_OUT);
  let nearest: number | undefined;
  let least = Number.POSITIVE_INFINITY;
  for (const spot of spots) {
    if (spot.low > top) continue;
    const [dx, dz] = [spot.x - x, spot.z - z];
    const distance = Math.hypot(dx, dz);
    if (distance - spot.out > metres || distance >= least) continue;
    const isOver = distance < Math.max(UNDERFOOT, spot.out);
    if (!(isOver || isAhead(heading, dx, dz, distance)) || !isLeft(spot.at)) continue;
    nearest = spot.at;
    least = distance;
  }
  return nearest;
}
