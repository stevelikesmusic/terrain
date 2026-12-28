import { expect, test } from 'vitest';
import { findUnbroken, hasRules } from './unbroken.ts';

const mutant = {
  status: 'Killed',
  mutatorName: 'StringLiteral',
  location: { start: { line: 1, column: 1 }, end: { line: 1, column: 2 } },
};
const file = 'shared/world/sky.ts';

test('a rule that was broken at least once is accepted', () => {
  expect(findUnbroken([file], { files: { [file]: { mutants: [mutant] } } })).toEqual([]);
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
