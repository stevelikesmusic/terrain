import { foodPlantsOf } from '@terrain/shared/world/food-plants.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { expect, test } from 'vitest';
import { fruitPlace } from './fruit-place.ts';
import { FOOD_MODELS } from './models.ts';

const plants = foodPlantsOf(theValley());
const number = plants.findIndex(({ kind }) => kind === 'skyplum');
const plant = plants[number] as (typeof plants)[number];

test('the fruit that is eaten is as high as it grows on its plant', () => {
  for (const [fruit, [, up]] of FOOD_MODELS.skyplum().fruitAt.entries())
    expect(fruitPlace(number, fruit)).toEqual({ x: plant.x, z: plant.z, up: up * plant.size });
});
