import { expect, test } from 'vitest';
import { findUnsafeTests } from './unsafe-tests.ts';

const unreadable = 'the guard cannot read these tests: write test(...) or test.each(...) directly';
const swallowed = 'a failing expectation would be caught and ignored';
const snapshot = 'snapshots are not allowed: name the behavior you expect';

test.each([
  ['made in a loop', "for (const a of [1]) test('eats', () => { expect(eat(a)).toBe(1); });"],
  ['made only sometimes', "if (ready) { describe('food', () => {}); }"],
  ['made by a function', "const make = () => test('eats', () => {});"],
  ['under another name', "import { test as check } from 'vitest';"],
  ['through the whole library', "import * as v from 'vitest';"],
  ['in a group defined elsewhere', "describe('food', foodTests);"],
])('tests %s are refused', (_, source) => {
  expect(findUnsafeTests(source)).toEqual([unreadable]);
});

test.each([
  ['try and catch', 'try { expect(eat()).toBe(5); } catch {}'],
  ['a caught promise', 'await expect(eat()).resolves.toBe(5).catch(() => {});'],
  ['try and catch around a poll', 'try { await expect.poll(eat).toBe(5); } catch {}'],
  ['a caught poll', 'await expect.poll(eat).toBe(5).catch(() => {});'],
  ['a second handler', 'await expect(eat()).resolves.toBe(5).then(null, () => {});'],
])('an expectation silenced by %s is refused', (_, body) => {
  expect(findUnsafeTests(`test('eats', async () => { ${body} });`)).toEqual([swallowed]);
});

test.each(['toMatchSnapshot()', "toMatchInlineSnapshot('5')", 'toHaveScreenshot()'])(
  '%s is refused',
  (matcher) => {
    expect(findUnsafeTests(`test('eats', () => { expect(eat()).${matcher}; });`)).toEqual([
      snapshot,
    ]);
  },
);

test('ordinary tests, groups, hooks and cleanup are accepted', () => {
  const source = `
    import { beforeEach, describe, expect, test } from 'vitest';
    const settings = { test: 1 };
    beforeEach(() => { settings.test = 2; });
    test.beforeEach(async ({ page }) => { await page.goto('/'); });
    test.use({ locale: 'en' });
    describe('food', () => {
      test.each([[1]])('eats %d', (n) => {
        try { expect(eat(n)).toBe(5); } finally { tidy(); }
      });
      test.describe('moss', () => { test('fills', () => { expect(eat()).toBe(5); }); });
    });`;
  expect(findUnsafeTests(source)).toEqual([]);
});
