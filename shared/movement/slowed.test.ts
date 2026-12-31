import { describe, expect, test } from 'vitest';
import { paceAt, UNSLOWED } from './slowed.ts';
import type { Pace } from './walk.ts';
import { walk } from './walk.ts';

const pace: Pace = {
  walkMetresPerSecond: 2,
  runMetresPerSecond: 6,
  roomMetres: 0.5,
  swimming: { metresPerSecond: 1, draughtMetres: 0.5 },
};
/** From step 40 on it keeps three quarters of its speed. */
const slowing = { share: 0.75, before: 1, from: 40 };

describe('a creature that is slowed', () => {
  test('walks, runs and swims at that share of its speed from the step it was announced for', () => {
    expect(paceAt(pace, slowing, 40)).toEqual({
      ...pace,
      walkMetresPerSecond: 1.5,
      runMetresPerSecond: 4.5,
      swimming: { metresPerSecond: 0.75, draughtMetres: 0.5 },
    });
  });

  test('goes as it did until that step', () => {
    expect(paceAt(pace, slowing, 39)).toEqual(pace);
    expect(paceAt(pace, { share: 1, before: 0.45, from: 40 }, 39).walkMetresPerSecond).toBe(0.9);
    expect(paceAt(pace, { share: 1, before: 0.45, from: 40 }, 40)).toEqual(pace);
  });

  test('covers that much less ground, on the same way', () => {
    const push = { x: 0, z: 1, run: false };
    const from = { x: 0, z: 0, heading: 0 };
    const usual = walk(from, push, pace, 0.1);
    const slow = walk(from, push, paceAt(pace, slowing, 40), 0.1);
    expect(slow.z - from.z).toBeCloseTo((usual.z - from.z) * 0.75, 9);
  });

  test('is not slowed at all before anything has made it so', () => {
    expect(paceAt(pace, UNSLOWED, 1)).toEqual(pace);
  });

  test('gets no swimming that its body does not have', () => {
    const { swimming: _, ...dry } = pace;
    expect(paceAt(dry, slowing, 40)).not.toHaveProperty('swimming');
  });
});
