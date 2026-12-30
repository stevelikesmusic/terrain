import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import type { Design } from '../design/format.ts';
import { starter } from '../design/starter.ts';
import { stanceOf } from '../movement/stance.ts';
import { change, partsOf, tuning, withoutParts } from '../testing/bodies.ts';
import { strider } from '../testing/examples.ts';
import { randomDesign } from '../testing/random-designs.ts';
import { randomRuns } from '../testing/random-runs.ts';
import { paceOf } from './pace.ts';

const settings = {
  ...tuning,
  movement: { walkMetresPerSecond: 3, runMetresPerSecond: 8, stopShortOfEdgeMetres: 5 },
  pace: { spread: 0.5, slowestShare: 0.5, fastestShare: 1.5 },
};
const run = (design: Design, how = settings) => paceOf(design, how).runMetresPerSecond;
const withLegs = (length: number) =>
  change(starter, (d) => {
    for (const leg of partsOf(d, 'leg')) leg.length = length;
  });
const legless = withoutParts(starter, 'leg', 'foot');

test('the first creature goes exactly as fast as the tuning file says, whatever the biology', () => {
  const pace = { walkMetresPerSecond: 3, runMetresPerSecond: 8, stopShortOfEdgeMetres: 5 };
  expect(paceOf(starter, settings)).toEqual(pace);
  const strong = { ...settings, bodyMovement: { ...settings.bodyMovement, strideSpeed: 5 } };
  expect(paceOf(starter, strong)).toEqual(pace);
});

describe('a body goes at a pace of its own', () => {
  test('longer legs are faster, short ones slower, and none slowest of all', () => {
    const paces = [withLegs(800), starter, withLegs(320), legless].map((one) => run(one));
    expect(paces).toEqual(paces.toSorted((a, b) => b - a));
    expect(new Set(paces).size).toBe(4);
  });

  test('legs that cannot carry a body do not make it faster: it slides on its belly', () => {
    const lively = { ...settings, pace: { ...settings.pace, slowestShare: 0.1 } };
    // Heavy feet and claws, so that it would show if they still counted.
    const stubby = change(strider, (d) => {
      // Too short to reach the ground.
      for (const leg of partsOf(d, 'leg')) Object.assign(leg, { length: 120, width: 40 });
      for (const foot of partsOf(d, 'foot')) Object.assign(foot, { length: 300, width: 300 });
      for (const claws of partsOf(d, 'claws')) Object.assign(claws, { length: 150, width: 50 });
    });
    expect(stanceOf(stubby).carriedBy).toBe('belly');
    const without = withoutParts(stubby, 'leg', 'foot', 'claws');
    expect(run(stubby, lively)).toBeCloseTo(run(without, lively), 10);
    // It still drags the rest of its weight along.
    expect(run(stubby, lively)).toBeLessThan(run(withoutParts(stubby, 'tail'), lively) * 0.99);
  });

  test('a creature that cannot breathe well on land is slower', () => {
    const gasping = change(starter, (d) => {
      Object.assign(d.organs, { lungs: 10 });
    });
    expect(run(gasping)).toBeLessThan(run(starter) * 0.95);
  });

  test('the spread says how much of what its body can do is seen in its pace', () => {
    const spread = (share: number) => ({ ...settings, pace: { ...settings.pace, spread: share } });
    const longLegs = withLegs(500);
    expect(run(longLegs, spread(0))).toBe(8);
    const [half, whole] = [run(longLegs, spread(0.5)) / 8, run(longLegs, spread(1)) / 8];
    expect(half).toBeGreaterThan(1.03);
    expect(half ** 2).toBeCloseTo(whole, 10);
  });

  test('its walk is as much slower or faster as its run', () => {
    const { walkMetresPerSecond, runMetresPerSecond } = paceOf(withLegs(500), settings);
    expect(walkMetresPerSecond / 3).toBeCloseTo(runMetresPerSecond / 8, 10);
  });

  test('no body is slower or faster than the limits', async () => {
    const wide = { ...settings, pace: { ...settings.pace, spread: 3 } };
    expect(run(legless, wide)).toBe(4);
    expect(run(withLegs(1000), wide)).toBe(12);
    const isWithin = (design: Design) => {
      expect(run(design)).toBeGreaterThanOrEqual(4);
      expect(run(design)).toBeLessThanOrEqual(12);
    };
    await fc.assert(fc.property(randomDesign, isWithin), randomRuns(200));
  });
});

test('with the numbers the game ships with, no body is dull to play, and very different bodies feel different', async () => {
  const isLively = (design: Design) => {
    const pace = paceOf(design, tuning);
    // The user found 4 and 1.5 very slow.
    expect(pace.runMetresPerSecond).toBeGreaterThan(4.5);
    expect(pace.walkMetresPerSecond).toBeGreaterThan(1.7);
  };
  await fc.assert(fc.property(randomDesign, isLively), randomRuns(200));
  expect(run(withLegs(800), tuning)).toBeGreaterThan(run(starter, tuning) * 1.2);
  expect(run(legless, tuning)).toBeLessThan(run(starter, tuning) * 0.7);
});
