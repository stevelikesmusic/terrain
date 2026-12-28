import { expect, test } from 'vitest';

test.skip('skipped', () => {
  expect([1].length).toBe(1);
});

test('has no assertion', () => {});

test('checks a fixed value', () => {
  expect(true).toBe(true);
});
