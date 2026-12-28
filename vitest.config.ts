import { defineConfig } from 'vitest/config';
import { refuseSkippedTests } from './scripts/guard/skipped-tests.ts';

export default defineConfig({
  test: {
    // Vitest finds .test and .spec files with any ending, in every folder but these.
    exclude: ['**/node_modules/**', '**/dist/**', 'docs/**', 'hub/**', 'e2e/**', '.stryker-tmp/**'],
    // Tests that try thousands of random creatures are slow on CI and while rules are broken on purpose.
    testTimeout: 30_000,
    allowOnly: false,
    expect: { requireAssertions: true },
    reporters: ['default', refuseSkippedTests],
  },
});
