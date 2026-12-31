import type { Place } from '@terrain/shared/movement/walk.ts';
import type { Doing } from '@terrain/shared/protocol/messages.ts';
import { leavesAt } from '../needs/browse.ts';
import { fruitPlace } from '../world/food/fruit-place.ts';
import type { Mind } from './mind.ts';

/**
 * What a creature here does with its head while a player does this with it, when its mouth reaches so far. It is the same
 * for your own and for a friend's.
 */
export function mindOf(
  { eats, fruit, browsing, droops }: Doing,
  place?: Place,
  eatReach?: number,
): Mind {
  const leaves = () =>
    browsing && place && eatReach !== undefined
      ? leavesAt(browsing, place, { metres: eatReach })
      : undefined;
  return { eats, food: fruit ? fruitPlace(fruit.plant, fruit.fruit) : leaves(), droops };
}
