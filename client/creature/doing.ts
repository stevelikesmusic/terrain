import type { Doing } from '@terrain/shared/protocol/messages.ts';
import { fruitPlace } from '../world/food/fruit-place.ts';
import type { Mind } from './mind.ts';

/** What a creature does with its head while a player does this with it. It is the same for your own and for a friend's. */
export function mindOf({ eats, fruit, droops }: Doing): Mind {
  return { eats, food: fruit && fruitPlace(fruit.plant, fruit.fruit), droops };
}
