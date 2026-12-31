import { boughOf } from '../world/boughs.ts';
import {
  type BrowseSource,
  type BrowseSpot,
  browseNear,
  browseSpot,
  type LeafyPlant,
} from '../world/browse.ts';
import { GRASS_METRES, grassSquare } from '../world/grass-squares.ts';
import { isAhead } from './ahead.ts';
import { leafFor } from './leaf-in-reach.ts';
import type { Place } from './walk.ts';

/** How far a creature's mouth goes, in metres. */
export interface Mouth {
  /** For grass: ahead of its middle. */
  metres: number;
  /** Above the ground. */
  top: number;
  /** Where its tip is, ahead of its middle, when it goes to leaves. */
  ahead: number;
}

/** Nearer than this to its middle a creature stands over grass, and needn't face it. */
const UNDERFOOT = 0.75;
/** No leaves of a plant of size 1 come further from its middle than this, and no plant is larger than this. */
const FURTHEST_OUT = 5 * 1.5;

/** A tree's low branch is a second place to eat from it, under the same number. */
function withBoughs(trees: LeafyPlant[]): LeafyPlant[] {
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

/** The nearest square of grass that a creature here gets its mouth to: in front of it, or under it. */
function grassInReach(place: Place, { metres }: Mouth, isLeft: (at: number) => boolean) {
  const { x, z, heading } = place;
  let nearest: number | undefined;
  let least = Number.POSITIVE_INFINITY;
  for (const spot of squaresNear(place, metres)) {
    const [dx, dz] = [spot.x - x, spot.z - z];
    const distance = Math.hypot(dx, dz);
    // Stryker disable next-line EqualityOperator: which of two equally near is taken makes no difference
    if (distance > metres || distance >= least) continue;
    // Stryker disable next-line EqualityOperator: no creature is exactly so far from a spot
    const isOver = distance < UNDERFOOT;
    if (!(isOver || isAhead(heading, dx, dz, distance)) || !isLeft(spot.at)) continue;
    nearest = spot.at;
    least = distance;
  }
  return nearest;
}

/**
 * The number of the place of this source that a creature here gets its mouth to: for leaves, the plant with a drawn leaf
 * where its mouth is. The server asks before it lets it eat, and the device to say that it can.
 */
export function browseInReach(
  of: BrowseSource,
  place: Place,
  mouth: Mouth,
  isLeft: (at: number) => boolean,
): number | undefined {
  if (of === 'grass') return grassInReach(place, mouth, isLeft);
  const found = browseNear(of, place.x, place.z, mouth.ahead + FURTHEST_OUT);
  // Stryker disable next-line ConditionalExpression: the tree with the number of another plant stands somewhere else
  const plants = of === 'tree' ? withBoughs(found) : found;
  let nearest: number | undefined;
  let least = Number.POSITIVE_INFINITY;
  for (const plant of plants) {
    const leaf = leafFor(plant, place, mouth);
    // Stryker disable next-line EqualityOperator: which of two equally good is taken makes no difference
    if (!leaf?.inReach || leaf.off >= least || !isLeft(plant.at)) continue;
    nearest = plant.at;
    least = leaf.off;
  }
  return nearest;
}
