import { spawnSync } from 'node:child_process';
import { changedFiles, projectFiles } from '../git.ts';
import { filesToMutate } from './files-to-mutate.ts';

const existing = projectFiles();
const files = filesToMutate(process.argv.includes('--all') ? existing : changedFiles(), existing);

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
