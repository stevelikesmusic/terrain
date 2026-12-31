import { foodPlantsOf } from '@terrain/shared/world/food-plants.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { expect, test } from 'vitest';
import { fruitPlace } from './fruit-place.ts';
import { FOOD_MODELS } from './models.ts';

const plants = foodPlantsOf(theValley());
const number = plants.findIndex(({ kind }) => kind === 'skyplum');
const plant = plants[number] as (typeof plants)[number];
const heights = FOOD_MODELS.skyplum().fruitAt.map(([, up]) => up * plant.size);

test('the fruit that is eaten next is the one that is picked next, as high as it grows', () => {
  for (const [i, up] of heights.entries())
    expect(fruitPlace(number, i + 1)).toEqual({ x: plant.x, z: plant.z, up });
});

test('a plant that nothing is told about is full, so the last of its fruit goes first', () => {
  expect(fruitPlace(number, Number.POSITIVE_INFINITY)?.up).toBe(heights.at(-1));
});
