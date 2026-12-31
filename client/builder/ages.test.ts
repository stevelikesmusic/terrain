import { starter } from '@terrain/shared/design/starter.ts';
import { ribbon } from '@terrain/shared/testing/examples.ts';
import { expect, test } from 'vitest';
import { boundsOf } from '../creature/bounds.ts';
import { AGES, asItIsAt } from './ages.ts';

test.each([
  ['the first creature', starter],
  ['one without legs', ribbon],
])('%s can be looked at as a baby, a young one, a grown one and an old one', (_, design) => {
  const long = (at: keyof typeof AGES) => {
    const { back, front } = boundsOf(asItIsAt(design, at).volumes);
    return front - back;
  };
  expect(Object.values(AGES).map(({ stage }) => stage)).toEqual([
    'baby',
    'young',
    'adult',
    'elder',
  ]);
  expect(long('baby')).toBeLessThan(long('young') * 0.8);
  expect(long('young')).toBeLessThan(long('grown') * 0.9);
  expect(long('old')).toBeCloseTo(long('grown'), 1);
  // Its first days as an elder hardly show, so the last ones are what there is to see.
  expect(asItIsAt(design, 'old').body.paleFace).toBeGreaterThan(0);
  expect(asItIsAt(design, 'grown').body).toBe(design);
});
