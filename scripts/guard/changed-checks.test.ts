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
  '.npmrc',
  'client/.npmrc',
  '.pnpmfile.cjs',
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

test('package.json must be explained unless only its packages change', () => {
  const before = { scripts: { test: 'vitest run' }, dependencies: { three: '1.0.0' } };
  const json = JSON.stringify;
  const explained = (after: object) => changed('client/package.json', json(before), json(after));

  expect(explained({ ...before, scripts: { test: 'true' } })).toEqual(['client/package.json']);
  expect(explained({ ...before, pnpm: { auditConfig: { ignoreGhsas: ['GHSA-0'] } } })).toEqual([
    'client/package.json',
  ]);
  expect(explained({ ...before, dependencies: { three: '2.0.0' } })).toEqual([]);
  expect(explained({ ...before, devDependencies: { ws: '1.0.0' } })).toEqual([]);
});
