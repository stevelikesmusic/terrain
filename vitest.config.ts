import { defineConfig } from 'vitest/config';
import { refuseSkippedTests } from './scripts/guard/skipped-tests.ts';

export default defineConfig({
  test: {
    // Vitest finds .test and .spec files with any ending, in every folder but these.
    exclude: [
      ...['**/node_modules/**', '**/dist/**', 'docs/**', 'hub/**', 'e2e/**', '.stryker-tmp/**'],
      // Promises about the game's numbers, checked by living whole lives, are most of the test time. They are
      // left out only while the rules are broken on purpose. That cannot hide a weak test: every break must
      // still be caught, now without their help.
      ...(process.env.BREAKING_RULES === 'true' ? ['scripts/testing/lives/balance.test.ts'] : []),
    ],
    // Tests that try thousands of random creatures are slow on CI and while rules are broken on purpose.
    testTimeout: 30_000,
    allowOnly: false,
    expect: { requireAssertions: true },
    reporters: ['default', refuseSkippedTests],
  },
});
