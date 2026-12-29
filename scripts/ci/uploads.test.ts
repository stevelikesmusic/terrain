import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const workflow = readFileSync(
  new URL('../../.github/workflows/checks.yml', import.meta.url),
  'utf8',
);

/** Each step that keeps files from a run, with what it is told. */
const uploads = workflow
  .split(/\n {6}- /)
  .filter((step) => step.includes('actions/upload-artifact@'));

describe('what CI keeps from a run', () => {
  it("is the game's own record of a failed browser test", () => {
    expect(uploads).toHaveLength(1);
    expect(uploads[0]).toMatch(/if: \$\{\{ !success\(\) \}\}/);
  });

  // Traces and pictures can show a sign-in address or a cookie. The record is checked not to, by diary.spec.ts.
  it('is nothing else, such as a trace or a picture', () => {
    const paths = uploads.flatMap((step) => [...step.matchAll(/ path: (.*)/g)].map((m) => m[1]));
    expect(paths).toEqual(['test-results/*/what-happened-*.txt']);
  });
});
