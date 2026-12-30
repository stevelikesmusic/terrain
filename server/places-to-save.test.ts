import { expect, test } from 'vitest';
import { placesToSave } from './places-to-save.ts';

const here = { x: 1, z: 2, heading: 3 };
const there = { x: 4, z: 5, heading: 6 };

test('one player who is nowhere does not keep the others from being saved', () => {
  let lost = 0;
  const places = placesToSave(
    [
      ['a', here],
      ['b', { ...here, x: Number.NaN }],
      ['c', undefined],
      ['d', there],
    ],
    () => lost++,
  );
  expect([...places]).toEqual([
    ['a', here],
    ['d', there],
  ]);
  // Someone who isn't in the world at all is no trouble.
  expect(lost).toBe(1);
});
