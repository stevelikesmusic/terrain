import { expect, test } from 'vitest';
import { findEmptyTests } from './empty-tests.ts';

const titles = (source: string) => findEmptyTests(source).map(({ title }) => title);

test.each([
  ['fixed values', 'expect(true).toBe(true);'],
  ['a value compared with itself', 'const food = eat(); expect(food).toEqual(food);'],
  ['nothing', 'eat();'],
  [
    'a fixed value beside a name like an assertion',
    'const expected = 5; expect(5).toBe(expected);',
  ],
  ['an expectation that is never finished', 'expect(eat());'],
  ['a poll that is never finished', 'await expect.poll(() => eat());'],
  ['a poll for nothing', 'await expect.poll().toBe(5);'],
  ['a poll of a fixed value', 'await expect.poll(() => 5).toBe(5);'],
  ['a poll of a fixed value in a block', 'await expect.poll(() => { return 5; }).toBe(5);'],
  [
    'a poll of a value compared with itself',
    'const food = eat(); await expect.poll(() => food).toBe(food);',
  ],
])('a test that checks %s is reported', (_, body) => {
  expect(titles(`test('eats', async () => { ${body} });`)).toEqual(['eats']);
});

test.each([
  ['a result', 'expect(eat()).toBe(5);'],
  ['a refusal', 'expect(() => eat(-1)).toThrow();'],
  ['a promise', 'await expect(eat()).resolves.toBe(5);'],
  ['a result that takes a while', 'await expect.poll(() => eat()).toBe(5);'],
  ['a slow result with a time limit', 'await expect.poll(() => eat(), { timeout: 9 }).toBe(5);'],
  ['a slow result that must not happen', 'await expect.poll(() => eat()).not.toBe(5);'],
  [
    'a slow result worked out in steps',
    'await expect.poll(() => { bite(); return eat(); }).toBe(5);',
  ],
  ['a slow result from a named function', 'await expect.poll(eat).toBe(5);'],
  ['a result through a helper', 'expectFed(eat());'],
  ['many random results', 'fc.assert(fc.property(fc.string(), expectFed));'],
  ['a result as well as a fixed value', 'expect(1).toBe(1); expect(eat()).toBe(5);'],
])('a test that checks %s is accepted', (_, body) => {
  const helper = 'function expectFed(result) { expect(result).toBe(5); }';
  expect(titles(`${helper} test('eats', async () => { ${body} });`)).toEqual([]);
});

test('an empty test inside a group is reported', () => {
  expect(titles("describe('food', () => { test('eats', () => {}); });")).toEqual(['eats']);
});
