import { expect, test } from 'vitest';
import { findUnbroken } from './unbroken.ts';

const file = 'shared/world/sky.ts';
const unbroken = (source: string, mutants: unknown[] | undefined) =>
  findUnbroken([{ file, source }], { files: mutants ? { [file]: { mutants } } : {} });

test('a rule that was broken at least once is accepted', () => {
  expect(unbroken('export const isDay = (time) => time < 5;', [{}])).toEqual([]);
});

test.each([
  ['with no breakages', []],
  ['missing from the report', undefined],
])('a rule %s is refused, because its tests proved nothing', (_, mutants) => {
  expect(unbroken('export const isDay = (time) => time < 5;', mutants)).toEqual([file]);
});

test('a file of types and re-exports has nothing to break', () => {
  const source = `import type { Sky } from './sky.ts';
    export type Phase = 'day' | 'night';
    export interface Clock { sky: Sky }
    export { skyAt } from './sky.ts';`;
  expect(unbroken(source, [])).toEqual([]);
});
