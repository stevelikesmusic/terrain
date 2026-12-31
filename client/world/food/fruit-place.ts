/* Where the fruit is that a creature eats, for its mouth to go to. */
import { foodPlantsOf } from '@terrain/shared/world/food-plants.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { FOOD_MODELS } from './models.ts';
import type { Point } from './shapes.ts';

/** Where each kind grows its fruit. Making a model takes a while, so each is made once. */
const grown = new Map<string, readonly Point[]>();

/** The next fruit to be picked from a plant with so many on it: its plant's place, and how high above the ground. */
export function fruitPlace(number: number, fruitOn: number) {
  const plant = foodPlantsOf(theValley())[number];
  if (!plant) return undefined;
  const { kind, x, z, size } = plant;
  const places = grown.get(kind) ?? FOOD_MODELS[kind]().fruitAt;
  grown.set(kind, places);
  const [, up] = places[Math.min(fruitOn, places.length) - 1] ?? [0, 0, 0];
  return { x, z, up: up * size };
}
