import { boughOf } from '../world/boughs.ts';
import { type BrowseSource, type BrowseSpot, browseNear, browseSpot } from '../world/browse.ts';
import { GRASS_METRES, grassSquare } from '../world/grass-squares.ts';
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

/** A tree's low branch is a second place to eat from it, under the same number. */
function withBoughs(trees: BrowseSpot[]): BrowseSpot[] {
  return trees.flatMap((tree) => {
    const bough = boughOf(tree.at);
    return bough ? [tree, bough] : [tree];
  });
}

function squaresNear({ x, z }: Place, metres: number): BrowseSpot[] {
  // Stryker disable next-line ArrayDeclaration: what is not a spot is never near enough
  const found: BrowseSpot[] = [];
  // Stryker disable next-line EqualityOperator: no square's middle is exactly on the edge of those looked at
  for (let east = x - metres; east <= x + metres + GRASS_METRES; east += GRASS_METRES)
    // Stryker disable next-line EqualityOperator: the same
    for (let south = z - metres; south <= z + metres + GRASS_METRES; south += GRASS_METRES) {
      const square = browseSpot('grass', grassSquare(east, south));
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
  const found =
    of === 'grass' ? squaresNear(place, metres) : browseNear(of, x, z, metres + FURTHEST_OUT);
  // Stryker disable next-line ConditionalExpression: the tree with the number of another plant stands somewhere else
  const spots = of === 'tree' ? withBoughs(found) : found;
  let nearest: number | undefined;
  let least = Number.POSITIVE_INFINITY;
  for (const spot of spots) {
    if (spot.low > top) continue;
    const [dx, dz] = [spot.x - x, spot.z - z];
    const distance = Math.hypot(dx, dz);
    // Stryker disable next-line EqualityOperator: which of two equally near is taken makes no difference
    if (distance - spot.out > metres || distance >= least) continue;
    // Stryker disable next-line EqualityOperator: no creature is exactly so far from a spot
    const isOver = distance < Math.max(UNDERFOOT, spot.out);
    if (!(isOver || isAhead(heading, dx, dz, distance)) || !isLeft(spot.at)) continue;
    nearest = spot.at;
    least = distance;
  }
  return nearest;
}
