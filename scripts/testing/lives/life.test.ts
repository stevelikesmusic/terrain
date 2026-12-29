import { describe, expect, test } from 'vitest';
import type { Design } from '../../../shared/design/format.ts';
import { change, tuning } from '../../../shared/testing/bodies.ts';
import { ribbon, strider } from '../../../shared/testing/examples.ts';
import { live } from './life.ts';
import { ZONES, type Zone } from './zones.ts';

const MINUTES = 45;
const life = (design: Design, zone: Zone) => live(design, [{ zone, minutes: MINUTES }], tuning);
const eating = (design: Design, diet: Design['organs']['diet']) =>
  change(design, (d) => {
    d.organs.diet = diet;
  });
const floor: Zone = ZONES['forest floor'];

test('a creature with food and water close by lives a full life', () => {
  const plenty: Zone = { ...floor, metresToWater: 1, metresToFood: { plants: 1 } };
  const { minutes, ranOutOf } = life(strider, plenty);
  expect({ minutes, ranOutOf }).toEqual({ minutes: MINUTES, ranOutOf: undefined });
});

test('with nothing it can eat, it runs out of food', () => {
  const { minutes, ranOutOf } = life(eating(strider, 'piscivore'), floor);
  expect(ranOutOf).toBe('food');
  expect(minutes).toBeLessThan(MINUTES);
});

test('with water too far away, it runs out of water', () => {
  const dry: Zone = { ...floor, metresToWater: 1_000_000 };
  expect(life(strider, dry).ranOutOf).toBe('water');
});

test('food further away takes more of its life', () => {
  const sparse: Zone = { ...floor, metresToFood: { plants: 40 } };
  const rich: Zone = { ...floor, metresToFood: { plants: 10 } };
  expect(life(strider, sparse).searching).toBeGreaterThan(life(strider, rich).searching);
  expect(life(strider, rich).searching).toBeGreaterThan(0);
});

/** A life counted in whole seconds a trip would hide small differences between bodies, and double others. */
test('a slightly slower body searches only slightly longer, at any speed', () => {
  // The same body in 2% steps of slower stride, from its own speed down to about two thirds of it.
  const searching = Array.from({ length: 20 }, (_, i) => {
    const slower = tuning.bodyMovement.strideSpeed * 0.98 ** i;
    const rules = { ...tuning, bodyMovement: { ...tuning.bodyMovement, strideSpeed: slower } };
    return live(strider, [{ zone: floor, minutes: MINUTES }], rules).searching;
  });
  for (let i = 1; i < searching.length; i++) {
    const growth = (searching[i] as number) / (searching[i - 1] as number);
    expect(growth).toBeGreaterThan(0.97);
    expect(growth).toBeLessThan(1.08);
  }
});

test('an omnivore eats everything it passes, so a second food makes life easier', () => {
  const omnivore = eating(strider, 'omnivore');
  const plants: Zone = { ...floor, metresToFood: { plants: 20 } };
  const both: Zone = { ...floor, metresToFood: { plants: 20, litter: 20 } };
  expect(life(omnivore, both).searching).toBeLessThan(life(omnivore, plants).searching);
});

describe('the body decides where life is easy', () => {
  const fisher = eating(ribbon, 'piscivore');

  test('a swimmer that eats fish does better in deep water than on the riverbank', () => {
    expect(life(fisher, ZONES['deep water']).searching).toBeLessThan(
      life(fisher, ZONES.riverbank).searching,
    );
  });

  test('warm blood spends more of its life looking for food and water', () => {
    const cold = change(strider, (d) => {
      d.blood = 'cold';
    });
    const sunny: Zone = { ...floor, sunshine: 1 };
    expect(life(strider, sunny).searching).toBeGreaterThan(life(cold, sunny).searching);
  });
});
