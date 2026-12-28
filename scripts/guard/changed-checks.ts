import type { Change, ChangedFile } from './changed-tests.ts';

/** Changed files that decide what the checks look at or how strict they are. */
export function findChangedChecks(_files: ChangedFile[]): Change[] {
  return [];
}
