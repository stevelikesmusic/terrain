import { describe, expect, test } from 'vitest';
import { foodPlantsOf } from '../world/food-plants.ts';
import { theValley } from '../world/valley.ts';
import { foodInReach } from './food-in-reach.ts';
import type { Place } from './walk.ts';

const plants = foodPlantsOf(theValley());
const plant = plants[0] as (typeof plants)[number];
const all = () => true;
/** A place this far from the plant, facing it, or turned this far away from it. */
const before = (metres: number, turned = 0): Place => ({
  x: plant.x - metres,
  z: plant.z,
  heading: Math.PI / 2 + turned,
});

describe('a plant to eat is in reach', () => {
  test('when it is in front and near enough', () => {
    expect(foodInReach(before(1.4), 1.5, all)).toBe(0);
  });

  test('not when it is too far, to the side, or behind', () => {
    expect(foodInReach(before(1.7), 1.5, all)).toBeUndefined();
    expect(foodInReach(before(1.4, Math.PI / 2), 1.5, all)).toBeUndefined();
    expect(foodInReach(before(1.4, Math.PI), 1.5, all)).toBeUndefined();
  });

  test.each([
    ['south', 0],
    ['north', Math.PI],
    ['at a slant', Math.PI * 0.75],
  ])(
    'when it lies %s of a creature that faces it, and not when that looks across',
    (_, heading) => {
      const place = {
        x: plant.x - Math.sin(heading) * 1.4,
        z: plant.z - Math.cos(heading) * 1.4,
        heading,
      };
      expect(foodInReach(place, 1.5, all)).toBe(0);
      for (const aside of [-Math.PI / 2, Math.PI / 2])
        expect(foodInReach({ ...place, heading: heading + aside }, 1.5, all)).toBeUndefined();
    },
  );

  test('and from any side by a creature that stands in it, since nobody bumps into it', () => {
    expect(foodInReach(before(0.2, Math.PI), 1.5, all)).toBe(0);
  });

  test('not when nothing grows on it', () => {
    expect(foodInReach(before(1.4), 1.5, (number) => number !== 0)).toBeUndefined();
  });
});
