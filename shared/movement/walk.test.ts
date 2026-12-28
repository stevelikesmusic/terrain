import { expect, test } from 'vitest';
import { walk } from './walk.ts';

const start = { x: 10, z: 20, heading: 0 };
const pace = { walkMetresPerSecond: 2, runMetresPerSecond: 5 };

test('a push moves the creature that way at walking pace, facing where it goes', () => {
  expect(walk(start, { x: 1, z: 0, run: false }, pace, 0.5)).toEqual({
    x: 11,
    z: 20,
    heading: Math.PI / 2,
  });
});

test('running uses the running pace', () => {
  expect(walk(start, { x: 0, z: 1, run: true }, pace, 0.5)).toEqual({ x: 10, z: 22.5, heading: 0 });
});

test('a half-pushed stick moves at half pace', () => {
  expect(walk(start, { x: 0, z: 0.5, run: false }, pace, 1).z).toBe(21);
});

test('pushing diagonally, or harder than possible, is no faster', () => {
  for (const push of [1, 1000]) {
    const to = walk(start, { x: push, z: push, run: false }, pace, 1);
    expect(Math.hypot(to.x - start.x, to.z - start.z)).toBeCloseTo(2, 10);
  }
});

test('without a push the creature stays and keeps facing the same way', () => {
  const facing = { ...start, heading: 1.2 };
  expect(walk(facing, { x: 0, z: 0, run: true }, pace, 1)).toEqual(facing);
});
