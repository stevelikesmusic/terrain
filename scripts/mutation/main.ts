import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { changedFiles, projectFiles } from '../git.ts';
import { filesToMutate } from './files-to-mutate.ts';
import { allowedByTypes } from './types.ts';
import { findUnbroken, hasRules } from './unbroken.ts';
import { type Report, unnoticed } from './verdict.ts';

const reportFile = 'reports/mutation/mutation.json';

const existing = projectFiles();
const changed = process.argv.includes('--all') ? existing : changedFiles();
const files = filesToMutate(changed, existing).filter((file) =>
  hasRules(readFileSync(file, 'utf8')),
);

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
  { stdio: 'inherit', env: { ...process.env, BREAKING_RULES: 'true' } },
);
if (error) throw error;
if (status !== 0) process.exit(1);

const report: Report = JSON.parse(readFileSync(reportFile, 'utf8'));
const unbroken = findUnbroken(files, report);
if (unbroken.length > 0) {
  console.error('Nothing in these files could be broken, so their tests proved nothing.');
  console.error('If a file only holds numbers, they belong in a JSON file.');
  console.error(unbroken.join('\n'));
  process.exit(1);
}

const missed = unnoticed(report);
const real = allowedByTypes(missed);
console.log(
  `The type checker would stop ${missed.length - real.length} of the unnoticed breakages.`,
);
if (real.length > 0) {
  console.error(`No test noticed these ${real.length} breakages:`);
  for (const { file, mutant } of real) {
    const { start } = mutant.location;
    const change = mutant.replacement?.replace(/\s+/g, ' ').slice(0, 100);
    console.error(`  ${file}:${start.line}:${start.column} ${mutant.mutatorName}: ${change}`);
  }
  process.exit(1);
}
