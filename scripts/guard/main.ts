import { existsSync, readFileSync } from 'node:fs';
import { branchStart, changedFiles, listFiles, projectFiles, run } from '../git.ts';
import { findChangedChecks } from './changed-checks.ts';
import { findChangedTests } from './changed-tests.ts';
import { findEmptyTests } from './empty-tests.ts';
import { findUnexplained } from './explanations.ts';
import { whyIgnored } from './ignored-code.ts';
import { isTestFile, isTestingCode } from './test-files.ts';
import { findUnsafeTests } from './unsafe-tests.ts';

const read = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8') : undefined);

const base = branchStart();
const existedBefore = new Set(listFiles('ls-tree', '-r', '--name-only', base));
const changed = changedFiles().map((file) => ({
  file,
  before: existedBefore.has(file) ? run('git', 'show', `${base}:${file}`) : undefined,
  after: read(file),
}));

const pullRequest = process.env.PULL_REQUEST;
const body = pullRequest
  ? run('gh', 'pr', 'view', pullRequest, '--json', 'body', '--jq', '.body')
  : '';

const changedTests = findChangedTests(
  changed.filter(({ file }) => isTestFile(file) || isTestingCode(file)),
);
const tests = findUnexplained(changedTests, body, 'Changed tests');
const checks = findUnexplained(findChangedChecks(changed), body, 'Changed checks');

const code = projectFiles().filter(
  (file) => /\.[cm]?[jt]sx?$/.test(file) && !/^(docs|hub)\//.test(file) && existsSync(file),
);
const ignored = code.flatMap((file) => {
  const reason = whyIgnored(file, read(file) ?? '');
  const unsafe =
    isTestFile(file) || isTestingCode(file) ? findUnsafeTests(read(file) ?? '', file) : [];
  return [reason, ...unsafe].filter(Boolean).map((problem) => `${file}: ${problem}`);
});
const empty = code
  .filter(isTestFile)
  .flatMap((file) =>
    findEmptyTests(read(file) ?? '', file).map(({ title }) => `${file}: ${title}`),
  );

if (ignored.length > 0) {
  console.error('The checks cannot vouch for this code:');
  for (const problem of ignored) console.error(`  ${problem}`);
}

if (empty.length > 0) {
  console.error('These tests cannot fail, because they check nothing that comes from the code:');
  for (const test of empty) console.error(`  ${test}`);
}

if (tests.length > 0) {
  console.error(
    'Existing tests were changed or removed. If a requirement changed, add these lines',
  );
  console.error('to the pull request under "## Changed tests". Otherwise fix the code instead.');
  for (const { title } of tests) {
    console.error(
      `- ${title}: <which requirement changed, and what still covers the old behavior>`,
    );
  }
}

if (checks.length > 0) {
  console.error('This changes the checks themselves. Add these lines to the pull request under');
  console.error('"## Changed checks", and tell the leader if any check becomes less strict.');
  for (const { title } of checks) console.error(`- ${title}: <why, and is any check less strict?>`);
}

// Without a pull request there is nowhere to explain yet, so unexplained changes are a reminder.
const problems = ignored.length + empty.length;
const unexplained = pullRequest ? tests.length + checks.length : 0;
if (problems + unexplained > 0) process.exit(1);
console.log('Test guard passed.');
