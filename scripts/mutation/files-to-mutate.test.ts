import { expect, test } from 'vitest';
import { filesToMutate } from './files-to-mutate.ts';

const existing = ['shared/world/sky.ts', 'shared/world/sky.test.ts', 'server/app.ts'];

test('changed rules in shared are broken on purpose', () => {
  expect(filesToMutate(['shared/world/sky.ts', 'server/app.ts'], existing)).toEqual([
    'shared/world/sky.ts',
  ]);
});

test('weakening or deleting only the test still checks the rule it covers', () => {
  expect(filesToMutate(['shared/world/sky.test.ts'], existing)).toEqual(['shared/world/sky.ts']);
});

test('a rule changed together with its test is checked once', () => {
  expect(filesToMutate(['shared/world/sky.ts', 'shared/world/sky.test.ts'], existing)).toEqual([
    'shared/world/sky.ts',
  ]);
});

test('deleted rules and files that are not code are left out', () => {
  expect(filesToMutate(['shared/world/old.ts', 'shared/tuning/tuning.json'], existing)).toEqual([]);
});
