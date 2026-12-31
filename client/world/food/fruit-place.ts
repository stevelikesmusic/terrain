/* Where the fruit is that a creature eats, for its mouth to go to. */
import { foodPlantsOf } from '@terrain/shared/world/food-plants.ts';
import { fruitAt } from '@terrain/shared/world/fruit-places.ts';
import { theValley } from '@terrain/shared/world/valley.ts';

/** This fruit of this plant: where it is, and how high above the ground at its plant's foot. */
export function fruitPlace(number: number, fruit: number) {
  const plant = foodPlantsOf(theValley())[number];
  if (!plant) return undefined;
  const { up } = fruitAt(plant, fruit);
  return { x: plant.x, z: plant.z, up };
}
