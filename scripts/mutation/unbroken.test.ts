import { describe, expect, test } from 'vitest';
import { findUnbroken, hasRules } from './unbroken.ts';

const file = 'shared/world/sky.ts';

test('a rule that was broken at least once is accepted', () => {
  expect(findUnbroken([file], { files: { [file]: { mutants: [{}] } } })).toEqual([]);
});

test.each([
  ['with no breakages', { [file]: { mutants: [] } }],
  ['missing from the report', {}],
])('a rule %s is refused, because its tests proved nothing', (_, files) => {
  expect(findUnbroken([file], { files })).toEqual([file]);
});

test('a file of types and re-exports has nothing to break, so it is left out', () => {
  const types = `import type { Sky } from './sky.ts';
    export type Phase = 'day' | 'night';
    export interface Clock { sky: Sky }
    export { skyAt } from './sky.ts';`;
  expect(hasRules(types)).toBe(false);
  expect(hasRules(`${types} export const isDay = (time) => time < 5;`)).toBe(true);
});

describe('lists of words', () => {
  const words = `export type Style = (typeof STYLES)['tail'][number];
    export const DIETS = ['herbivore', 'carnivore'] as const;
    export const STYLES = { head: ['round', 'long'], 'tail': ['blunt'] } as const;
    const GREETING = 'hello' as const;`;

  test('a file of only types and fixed lists of words has nothing to break', () => {
    expect(hasRules(words)).toBe(false);
  });

  test.each([
    ['a number', "export const SIZES = ['small', 3] as const;"],
    ['a number as a name', "export const SIZES = { 3: 'small' } as const;"],
    ['a function', 'export function first() { return DIETS[0]; }'],
    ['a function in a list', "export const MAKERS = ['a', () => 'b'] as const;"],
    ['a computed value', "export const PLURALS = ['cat' + 's'] as const;"],
    ['a computed name', "export const BY_NAME = { [DIETS[0]]: 'plants' } as const;"],
    ['a value from elsewhere', "export const MIXED = { head: DIETS, tail: ['blunt'] } as const;"],
    ['a spread list', "export const MORE = [...DIETS, 'omnivore'] as const;"],
    ['a spread object', "export const MORE = { ...STYLES, leg: ['plain'] } as const;"],
    ['a template', 'export const NAMES = [`plain`] as const;'],
    ['a gap', "export const GAPS = ['a', , 'b'] as const;"],
    ['words that are not fixed', "export const LOOSE = ['herbivore', 'carnivore'];"],
    ['a rule beside the words', "export const A = ['a'] as const, b = (n) => n < 5;"],
    ['words taken apart', "export const [a = 5] = ['a'] as const;"],
  ])('%s still counts as a rule', (_, code) => {
    expect(hasRules(`${words}\n${code}`)).toBe(true);
  });
});
