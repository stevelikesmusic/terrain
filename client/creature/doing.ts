import type { Design } from '@terrain/shared/design/format.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import type { Doing } from '@terrain/shared/protocol/messages.ts';
import { leafMouth } from '../needs/leaf-mouth.ts';
import { leavesAt } from '../needs/browse.ts';
import { fruitPlace } from '../world/food/fruit-place.ts';
import type { Mind } from './mind.ts';

/**
 * What a creature here does with its head while a player does this with it, when this is its body. It is the same
 * for your own and for a friend's.
 */
export function mindOf(
  { eats, fruit, browsing, droops }: Doing,
  place?: Place,
  body?: Design,
): Mind {
  const leaves = () =>
    browsing && place && body ? leavesAt(browsing, place, leafMouth(body)) : undefined;
  return { eats, food: fruit ? fruitPlace(fruit.plant, fruit.fruit) : leaves(), droops };
}
