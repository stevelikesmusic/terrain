import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { changedLines, listFiles } from './git.ts';

test('files with accents, quotes and spaces are listed by their real names', () => {
  const folder = mkdtempSync(join(tmpdir(), 'terrain-git-'));
  onTestFinished(() => rmSync(folder, { recursive: true }));
  execFileSync('git', ['init', '--quiet', folder]);
  const names = ['a "quoted" name.test.ts', 'fougère.test.ts'];
  for (const name of names) writeFileSync(join(folder, name), '');
  expect(listFiles('-C', folder, 'ls-files', '--others')).toEqual(names);
});

test('changed lines are found where they are now, and removed lines count where they were', () => {
  const diff = `--- a/sky.ts
+++ b/sky.ts
@@ -3 +3,2 @@ export function skyAt(
-old
+new
+more
@@ -20,2 +20,0 @@
-gone
-gone too`;
  expect(changedLines(diff)).toEqual(['3-4', '20-21']);
});
