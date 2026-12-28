import { defineConfig } from 'vitest/config';
import { refuseSkippedTests } from './scripts/guard/skipped-tests.ts';

export default defineConfig({
  test: {
    // Vitest finds .test and .spec files with any ending, in every folder but these.
    exclude: ['**/node_modules/**', '**/dist/**', 'docs/**', 'hub/**', 'e2e/**', '.stryker-tmp/**'],
    allowOnly: false,
    expect: { requireAssertions: true },
    reporters: ['default', refuseSkippedTests],
  },
});
