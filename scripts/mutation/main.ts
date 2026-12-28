import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { changedFiles, projectFiles } from '../git.ts';
import { filesToMutate } from './files-to-mutate.ts';
import { findUnbroken } from './unbroken.ts';

const reportFile = 'reports/mutation/mutation.json';

const existing = projectFiles();
const files = filesToMutate(process.argv.includes('--all') ? existing : changedFiles(), existing);

if (files.length === 0) {
  console.log('No rules in shared changed, so there is nothing to break on purpose.');
  process.exit();
}

console.log(`Breaking these on purpose, to see whether the tests notice:\n${files.join('\n')}`);
rmSync(reportFile, { force: true });
const { status, error } = spawnSync(
  'stryker',
  // Leave half of a shared computer free. CI has nothing else to do.
  ['run', '--mutate', files.join(','), '--concurrency', process.env.CI ? '100%' : '50%'],
  { stdio: 'inherit' },
);
if (error) throw error;
if (status !== 0) process.exit(1);

const rules = files.map((file) => ({ file, source: readFileSync(file, 'utf8') }));
const unbroken = findUnbroken(rules, JSON.parse(readFileSync(reportFile, 'utf8')));
if (unbroken.length > 0) {
  console.error('Nothing in these files could be broken, so their tests proved nothing.');
  console.error('If a file only holds numbers, they belong in a JSON file.');
  console.error(unbroken.join('\n'));
  process.exit(1);
}
