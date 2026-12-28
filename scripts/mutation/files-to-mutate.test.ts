import { expect, test } from 'vitest';
import { whatToMutate } from './files-to-mutate.ts';

const existing = [
  'shared/world/sky.ts',
  'shared/world/sky.test.ts',
  'shared/testing/random-skies.ts',
  'server/app.ts',
];
const lines = (file: string) => (file === 'shared/world/sky.ts' ? ['3-5', '9-9'] : ['1-1']);

test('only the changed lines of a rule in shared are broken on purpose', () => {
  expect(whatToMutate(['shared/world/sky.ts', 'server/app.ts'], existing, lines)).toEqual([
    'shared/world/sky.ts:3-5',
    'shared/world/sky.ts:9-9',
  ]);
});

test('a new rule is broken everywhere, even before it has a test', () => {
  expect(whatToMutate(['shared/world/sky.ts'], existing, () => undefined)).toEqual([
    'shared/world/sky.ts',
  ]);
});

test.each([
  ['alone', ['shared/world/sky.test.ts']],
  ['together with its rule', ['shared/world/sky.ts', 'shared/world/sky.test.ts']],
])('a test changed or deleted %s must still notice every way its rule can break', (_, changed) => {
  expect(whatToMutate(changed, existing, lines)).toEqual(['shared/world/sky.ts']);
});

test('deleted rules, code that only helps tests and files that are not code are left out', () => {
  const changed = [
    'shared/world/old.ts',
    'shared/testing/random-skies.ts',
    'shared/tuning/tuning.json',
  ];
  expect(whatToMutate(changed, existing, lines)).toEqual([]);
});
