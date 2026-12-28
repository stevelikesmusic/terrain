import { expect, test } from 'vitest';
import { randomRuns } from './random-runs.ts';

test('a normal run tries every case, different ones each time', () => {
  expect(randomRuns(2000, false)).toEqual({ numRuns: 2000 });
});

test('while rules are broken on purpose, fewer cases are tried, always the same ones', () => {
  const runs = randomRuns(2000, true);
  expect(runs).toEqual({ numRuns: 100, seed: 1, endOnFailure: true });
  expect(randomRuns(2000, true)).toEqual(runs);
});

test('a small test still tries enough cases to notice a broken rule', () => {
  expect(randomRuns(100, true).numRuns).toBe(50);
  expect(randomRuns(20, true).numRuns).toBe(20);
});
