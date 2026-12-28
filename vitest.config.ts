import { defineConfig } from 'vitest/config';
import { refuseSkippedTests } from './scripts/guard/skipped-tests.ts';

export default defineConfig({
  test: {
    include: ['{client,server,shared,scripts}/**/*.test.ts'],
    allowOnly: false,
    expect: { requireAssertions: true },
    reporters: ['default', refuseSkippedTests],
  },
});
