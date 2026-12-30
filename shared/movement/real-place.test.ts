import { expect, test } from 'vitest';
import { isRealPlace } from './real-place.ts';

const place = { x: 1, z: -2, heading: 0.5 };

test('a place is real when all of it is numbers that have an end', () => {
  expect(isRealPlace(place)).toBe(true);
  expect(isRealPlace({ x: 0, z: 0, heading: 0 })).toBe(true);
});

// A message turns what is no number into null.
test.each([Number.NaN, Number.POSITIVE_INFINITY, null])('%s is nowhere', (nowhere) => {
  for (const part of ['x', 'z', 'heading'])
    expect(isRealPlace({ ...place, [part]: nowhere })).toBe(false);
});
