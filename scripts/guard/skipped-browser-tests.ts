import type { FullResult, Reporter, Suite } from '@playwright/test/reporter';

/** Fails a browser run when a test did not run, or is marked as expected to fail. */
export default class RefuseSkippedTests implements Reporter {
  private suite: Suite | undefined;

  onBegin(_: unknown, suite: Suite) {
    this.suite = suite;
  }

  async onEnd(): Promise<{ status?: FullResult['status'] }> {
    const refused = this.suite?.allTests().filter((test) => test.expectedStatus !== 'passed') ?? [];
    for (const test of refused) {
      console.error(`Refused: "${test.title}" is skipped, unfinished or expected to fail.`);
    }
    return refused.length > 0 ? { status: 'failed' } : {};
  }
}
