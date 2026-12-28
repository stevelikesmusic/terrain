import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { type Condition, lifeMinutes } from '../../../shared/biology/age.ts';
import { bodyTraits } from '../../../shared/biology/body.ts';
import { tuning } from '../../../shared/testing/bodies.ts';
import { strider } from '../../../shared/testing/examples.ts';
import { randomDesign } from '../../../shared/testing/random-designs.ts';
import { sharesOf } from './care.ts';

const here = { altitude: 0, wetness: 0, roughness: 0 };
const bodies = (await fc.sample(randomDesign, { numRuns: 1000, seed: 1 })).map((design) => ({
  design,
  body: bodyTraits(design, here, tuning),
}));

/** Minutes a body lives when its time is split between conditions like this. */
const lifeOf = ({ design, body }: (typeof bodies)[number], shares: Record<Condition, number>) =>
  1 /
  Object.entries(shares).reduce(
    (used, [condition, share]) =>
      used + share / lifeMinutes(design, body, condition as Condition, tuning),
    0,
  );
const middle = (shares: Record<Condition, number>) =>
  bodies.map((b) => lifeOf(b, shares)).sort((a, b) => a - b)[bodies.length / 2] ?? 0;

/** The promises about how long a life is, kept by the game's own numbers. */
describe('the middle one of 1,000 random bodies', () => {
  const ordinary = sharesOf(strider, tuning.reserves.warnBelow);
  const excellent = sharesOf(strider, 0.75);
  const neglected = { thriving: 0, peckish: 0, suffering: 1 };

  test('lives about 45 minutes with ordinary care', () => {
    expect(middle(ordinary)).toBeGreaterThan(41);
    expect(middle(ordinary)).toBeLessThan(49);
  });

  test('lives about 60 with excellent care throughout', () => {
    expect(middle(excellent)).toBeGreaterThan(55);
    expect(middle(excellent)).toBeLessThan(65);
  });

  test('lives about 30 if neglected throughout', () => {
    expect(middle(neglected)).toBeGreaterThan(27);
    expect(middle(neglected)).toBeLessThan(33);
  });
});

test('one more minute of weakness never costs more than three minutes of life', () => {
  for (const { design, body } of bodies.slice(0, 100)) {
    const whole = (c: Condition) => lifeMinutes(design, body, c, tuning);
    // The weak minute uses a bigger share of the life than a good one, and the rest is what it costs.
    expect(whole('thriving') / whole('suffering') - 1).toBeLessThan(3);
  }
});

test('the players in these promises are who they say', () => {
  const shares = sharesOf(strider, tuning.reserves.warnBelow);
  expect(shares.suffering).toBe(0);
  expect(shares.peckish).toBeGreaterThan(0.2);
  expect(sharesOf(strider, 0.75).thriving).toBeGreaterThan(0.99);
});
