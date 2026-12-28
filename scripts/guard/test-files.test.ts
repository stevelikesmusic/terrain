import { expect, test } from 'vitest';
import { isTestFile } from './test-files.ts';

test.each(['shared/a.test.ts', 'client/a.spec.tsx', 'new/a.test.mjs', 'e2e/first-walk.ts'])(
  '%s is guarded as a test',
  (file) => {
    expect(isTestFile(file)).toBe(true);
  },
);

test.each(['shared/test.ts', 'client/latest.ts', 'docs/a.test.ts'])('%s is not a test', (file) => {
  expect(isTestFile(file)).toBe(false);
});
