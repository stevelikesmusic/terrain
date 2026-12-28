import { expect, test } from 'vitest';
import { findUnexplained } from './explanations.ts';

const change = { file: 'eat.test.ts', title: 'eating lowers hunger' };

test('a change explained under "Changed tests" is accepted', () => {
  const body = `Food update

## Changed tests
- eating lowers hunger: the design now halves hunger; the new halving test covers it.

## Notes
None`;
  expect(findUnexplained([change], body, 'Changed tests')).toEqual([]);
});

test.each([
  ['no description at all', ''],
  ['another section', '## Notes\n- eating lowers hunger: the design now halves hunger instead.'],
  ['a title without a reason', '## Changed tests\n- `eating lowers hunger`: ok'],
  [
    'a different test',
    '## Changed tests\n- drinking lowers thirst: the design changed the amount.',
  ],
  [
    'hidden template text',
    '## Changed tests\n<!-- eating lowers hunger: the design now halves hunger instead. -->',
  ],
])('a change is unexplained when the pull request has %s', (_, body) => {
  expect(findUnexplained([change], body, 'Changed tests')).toEqual([change]);
});

test('one line cannot explain two tests that share a title', () => {
  const other = { file: 'drink.test.ts', title: 'eating lowers hunger' };
  const body = '## Changed tests\n- eating lowers hunger: the design now halves hunger instead.';
  expect(findUnexplained([change, other], body, 'Changed tests')).toEqual([other]);
});

test('an explanation counts only under its own heading', () => {
  const body = '## Changed checks\n- eating lowers hunger: the design now halves hunger instead.';
  expect(findUnexplained([change], body, 'Changed checks')).toEqual([]);
  expect(findUnexplained([change], body, 'Changed tests')).toEqual([change]);
});
