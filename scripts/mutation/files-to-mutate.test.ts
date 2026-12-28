import { expect, test } from 'vitest';
import { filesToMutate } from './files-to-mutate.ts';

const existing = [
  'shared/world/sky.ts',
  'shared/world/sky.test.ts',
  'shared/testing/random-skies.ts',
  'server/app.ts',
];

test.each([
  ['a rule', ['shared/world/sky.ts', 'server/app.ts']],
  ['only its test, even by deleting it', ['shared/world/sky.test.ts']],
  ['both', ['shared/world/sky.ts', 'shared/world/sky.test.ts']],
])('changing %s breaks that whole rule on purpose', (_, changed) => {
  expect(filesToMutate(changed, existing)).toEqual(['shared/world/sky.ts']);
});

test('deleted rules, code that only helps tests and files that are not code are left out', () => {
  const changed = [
    'shared/world/old.ts',
    'shared/testing/random-skies.ts',
    'shared/tuning/tuning.json',
  ];
  expect(filesToMutate(changed, existing)).toEqual([]);
});
