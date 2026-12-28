import { expect, test } from 'vitest';
import { findChangedChecks } from './changed-checks.ts';

const changed = (file: string, before: string | undefined, after: string | undefined) =>
  findChangedChecks([{ file, before, after }]).map(({ title }) => title);

test.each([
  '.github/workflows/checks.yml',
  '.githooks/pre-push',
  '.gitleaksignore',
  '.gitleaks.toml',
  '.gitignore',
  'biome.json',
  'client/biome.json',
  'tsconfig.base.json',
  'client/tsconfig.json',
  'vitest.config.ts',
  'shared/vitest.config.ts',
  'playwright.config.ts',
  'stryker.config.json',
  'pnpm-workspace.yaml',
])('a change to %s must be explained', (file) => {
  expect(changed(file, 'a', 'b')).toEqual([file]);
  expect(changed(file, undefined, 'b')).toEqual([file]);
  expect(changed(file, 'a', undefined)).toEqual([file]);
});

test('a change to a script the checks use must be explained, but a new script need not be', () => {
  expect(changed('scripts/check-size.ts', 'a', 'b')).toEqual(['scripts/check-size.ts']);
  expect(changed('scripts/check-size.ts', 'a', undefined)).toEqual(['scripts/check-size.ts']);
  expect(changed('scripts/check-size.ts', undefined, 'b')).toEqual([]);
});

test.each([
  'client/main.ts',
  'shared/tuning/tuning.json',
  'scripts/guard/main.test.ts',
  'README.md',
])('a change to %s is not a change to the checks', (file) => {
  expect(changed(file, 'a', 'b')).toEqual([]);
});

test('package.json must be explained when a command changes, not when a package is added', () => {
  const before = { scripts: { test: 'vitest run' } };
  const quieter = { scripts: { test: 'true' } };
  const withPackage = { ...before, dependencies: { three: '1.0.0' } };
  const json = JSON.stringify;
  expect(changed('package.json', json(before), json(quieter))).toEqual(['package.json']);
  expect(changed('client/package.json', json(before), json(quieter))).toEqual([
    'client/package.json',
  ]);
  expect(changed('package.json', json(before), json(withPackage))).toEqual([]);
});
