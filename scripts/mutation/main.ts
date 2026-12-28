import { spawnSync } from 'node:child_process';
import { branchStart, changedFiles, changedLines, listFiles, projectFiles, run } from '../git.ts';
import { whatToMutate } from './files-to-mutate.ts';

const base = branchStart();
const existedBefore = new Set(listFiles('ls-tree', '-r', '--name-only', base));

/** Where a rule differs from the start of the branch, or undefined when the whole rule is new. */
const linesChangedIn = (file: string) =>
  existedBefore.has(file)
    ? changedLines(run('git', 'diff', '--unified=0', base, '--', file))
    : undefined;

const existing = projectFiles();
const files = process.argv.includes('--all')
  ? whatToMutate(existing, existing, () => undefined)
  : whatToMutate(changedFiles(), existing, linesChangedIn);

if (files.length === 0) {
  console.log('No rules in shared changed, so there is nothing to break on purpose.');
  process.exit();
}

console.log(`Breaking these on purpose, to see whether the tests notice:\n${files.join('\n')}`);
const { status, error } = spawnSync(
  'stryker',
  // Leave half of a shared computer free. CI has nothing else to do.
  ['run', '--mutate', files.join(','), '--concurrency', process.env.CI ? '100%' : '50%'],
  { stdio: 'inherit' },
);
if (error) throw error;
process.exit(status ?? 1);
