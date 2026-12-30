import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import type { Design } from '../design/format.ts';
import { spineLength } from '../design/rules.ts';
import { loadDesign, saveDesign } from '../design/save.ts';
import { starter } from '../design/starter.ts';
import { change, partsOf, tuning } from '../testing/bodies.ts';
import { randomDesign } from '../testing/random-designs.ts';
import { randomRuns } from '../testing/random-runs.ts';
import { isAllowed, toAllowed } from './allowance.ts';
import { dryWeightOf } from './body.ts';
import { growthOf } from './growth.ts';

const withBudget = (budget: number) => ({ ...tuning, growth: { ...tuning.growth, budget } });
const withRoom = (chestRoom: number) => ({ ...tuning, organs: { chestRoom } });
const giant = change(starter, (d) => {
  for (const segment of d.spine) Object.assign(segment, { length: 500, width: 700 });
});
const organsOf = ({ organs: { heart, lungs, gills, stomach } }: Design) =>
  heart + lungs + gills + stomach;

describe('a new design is allowed', () => {
  test('when it takes no more growth than there is, and not when it takes more', () => {
    expect(isAllowed(starter, tuning)).toBe(true);
    expect(isAllowed(giant, tuning)).toBe(false);
    expect(isAllowed(giant, withBudget(1000))).toBe(true);
    expect(isAllowed(starter, withBudget(20))).toBe(false);
  });

  test('when it takes all the growth there is', () => {
    const all = growthOf(starter, { dryWeightKg: dryWeightOf(starter, tuning) }, tuning);
    expect(isAllowed(starter, withBudget(all))).toBe(true);
  });

  test('when the chest holds its organs, and not when they are too big for it', () => {
    // Its chest is a little flat, so it holds 96 of every 100.
    const full = organsOf(starter) / 0.96;
    expect(isAllowed(starter, withRoom(full + 0.1))).toBe(true);
    expect(isAllowed(starter, withRoom(full - 0.1))).toBe(false);
  });

  test('without counting the brain among the organs in the chest', () => {
    const clever = change(starter, (d) => {
      d.organs.brain = 100;
    });
    expect(isAllowed(clever, withRoom(160))).toBe(true);
  });
});

describe('a design that is not allowed is made to fit', () => {
  test('by making all of it smaller, and no more than needed', () => {
    const smaller = toAllowed(giant, tuning);
    expect(isAllowed(smaller, tuning)).toBe(true);
    expect(isAllowed(smaller, withBudget(tuning.growth.budget - 1))).toBe(false);
    const share = spineLength(smaller.spine) / spineLength(giant.spine);
    expect(share).toBeLessThan(1);
    expect(smaller.spine[3]?.width).toBeCloseTo(700 * share, -1);
    const [before, after] = [giant, smaller].map((d) => partsOf(d, 'leg')[0]?.length ?? 0);
    expect(after).toBeCloseTo((before ?? 0) * share, -1);
    expect(smaller.color).toEqual(giant.color);
    expect(smaller.organs).toEqual(giant.organs);
  });

  test('by making only its organs smaller when just those are too big', () => {
    const { organs, ...body } = toAllowed(starter, withRoom(100));
    const { organs: before, ...same } = starter;
    expect(body).toEqual(same);
    expect(isAllowed({ ...body, organs }, withRoom(100))).toBe(true);
    expect(organs.heart).toBe(32);
    expect(organs.brain).toBe(before.brain);
  });

  test('without touching organs that fill the chest exactly', () => {
    // Its chest holds 96 of every 100, and its organs are 150 together.
    const tooBig = { ...withRoom(150 / 0.96), growth: withBudget(100).growth };
    expect(toAllowed(giant, tooBig).organs).toEqual(giant.organs);
  });

  test('by making the stomach smaller before a heart and lungs of the same size', () => {
    const { heart, lungs, stomach } = toAllowed(starter, withRoom(155.5)).organs;
    expect({ heart, lungs, stomach }).toEqual({ heart: 50, lungs: 50, stomach: 49 });
  });

  test('and one that is allowed stays exactly as it is', () => {
    expect(toAllowed(starter, tuning)).toBe(starter);
  });

  test('whatever it is, and can then be saved', async () => {
    const fits = fc.property(randomDesign, (design) => {
      const fitted = toAllowed(design, tuning);
      expect(isAllowed(fitted, tuning)).toBe(true);
      expect(loadDesign(saveDesign(fitted))).toEqual({ ok: true, design: fitted });
    });
    await fc.assert(fits, randomRuns(300));
  });
});
