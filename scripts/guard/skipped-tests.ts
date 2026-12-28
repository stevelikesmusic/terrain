import type { Reporter, TestModule } from 'vitest/node';

/** Fails the run when a test did not run, or is marked as expected to fail. */
export const refuseSkippedTests: Reporter = {
  onTestRunEnd(modules: readonly TestModule[]) {
    // Running one test by name skips the rest on purpose.
    if (process.argv.some((option) => /^(-t|--testNamePattern)/.test(option))) return;

    const tests = modules.flatMap((module) => [...module.children.allTests()]);
    const refused = tests.filter((test) => test.result().state === 'skipped' || test.options.fails);
    for (const test of refused) {
      console.error(`Refused: "${test.fullName}" is skipped, unfinished or expected to fail.`);
    }
    if (refused.length > 0) process.exitCode = 1;
  },
};
