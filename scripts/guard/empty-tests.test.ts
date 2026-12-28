import { expect, test } from 'vitest';
import { findEmptyTests } from './empty-tests.ts';

const titles = (source: string) => findEmptyTests(source).map(({ title }) => title);

test.each([
  ['fixed values', 'expect(true).toBe(true);'],
  ['a value compared with itself', 'const food = eat(); expect(food).toEqual(food);'],
  ['nothing', 'eat();'],
  ['an expectation that is never finished', 'expect(eat());'],
])('a test that checks %s is reported', (_, body) => {
  expect(titles(`test('eats', async () => { ${body} });`)).toEqual(['eats']);
});

test.each([
  ['a result', 'expect(eat()).toBe(5);'],
  ['a refusal', 'expect(() => eat(-1)).toThrow();'],
  ['a promise', 'await expect(eat()).resolves.toBe(5);'],
  ['a result through a helper', 'expectFed(eat());'],
  ['many random results', 'fc.assert(fc.property(fc.string(), expectFed));'],
  ['a result as well as a fixed value', 'expect(1).toBe(1); expect(eat()).toBe(5);'],
])('a test that checks %s is accepted', (_, body) => {
  const helper = 'function expectFed(result) { expect(result).toBe(5); }';
  expect(titles(`${helper} test('eats', async () => { ${body} });`)).toEqual([]);
});
