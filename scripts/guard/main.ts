import { existsSync, readFileSync } from 'node:fs';
import { branchStart, changedFiles, lines, run } from '../git.ts';
import { findChangedTests } from './changed-tests.ts';
import { findEmptyTests } from './empty-tests.ts';
import { findUnexplained } from './explanations.ts';

const isTest = (file: string) => /\.(test|spec)\.ts$/.test(file);
const read = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8') : undefined);

const base = branchStart();
const existedBefore = new Set(lines(run('git', 'ls-tree', '-r', '--name-only', base)));
const changes = findChangedTests(
  changedFiles()
    .filter(isTest)
    .map((file) => ({
      file,
      before: existedBefore.has(file) ? run('git', 'show', `${base}:${file}`) : undefined,
      after: read(file),
    })),
);

const pullRequest = process.env.PULL_REQUEST;
const body = pullRequest
  ? run('gh', 'pr', 'view', pullRequest, '--json', 'body', '--jq', '.body')
  : undefined;
const unexplained = findUnexplained(changes, body ?? '');

const empty = lines(run('git', 'ls-files', '--cached', '--others', '--exclude-standard'))
  .filter(isTest)
  .flatMap((file) => findEmptyTests(read(file) ?? '').map(({ title }) => `${file}: ${title}`));

if (empty.length > 0) {
  console.error('These tests cannot fail, because they check nothing that comes from the code:');
  for (const test of empty) console.error(`  ${test}`);
}

if (unexplained.length > 0) {
  console.error(
    'Existing tests were changed or removed. If a requirement changed, add these lines',
  );
  console.error('to the pull request under "## Changed tests". Otherwise fix the code instead.');
  for (const { title } of unexplained) {
    console.error(
      `- ${title}: <which requirement changed, and what still covers the old behavior>`,
    );
  }
}

// Without a pull request there is nowhere to explain yet, so changes are only a reminder.
const failed = empty.length > 0 || (pullRequest && unexplained.length > 0);
if (failed) process.exit(1);
console.log(`Test guard passed. Existing tests changed: ${changes.length}.`);
