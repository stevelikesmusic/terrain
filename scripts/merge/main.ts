import { parseArgs } from 'node:util';
import { contents, differentFiles, run } from '../git.ts';
import { findChangedChecks } from '../guard/changed-checks.ts';
import { confirmationNeeded, reasonsNotToMerge } from './merge-rules.ts';

const requiredChecks = ['Code', 'Browser', 'Security', 'Mutation', 'Test guard'];

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { check: { type: 'boolean' }, 'accept-checks': { type: 'string' } },
});
const number = positionals[0];
if (!number || !/^\d+$/.test(number)) {
  stop('Usage: pnpm merge <pull request number> [--check] [--accept-checks=<commit>]');
}

const fields = 'state,isDraft,baseRefName,mergeable,statusCheckRollup,headRefOid';
const pullRequest = JSON.parse(run('gh', 'pr', 'view', number, '--json', fields));
const commit: string = pullRequest.headRefOid;
run('git', 'fetch', '--quiet', 'origin', 'main', `pull/${number}/head`);

// The rules must be the ones on main, not those of a branch that may have loosened them.
if (differentFiles('origin/main').length > 0) {
  stop('Run this from an unchanged, up-to-date checkout of main.');
}

const newOnMain = differentFiles(`${commit}...origin/main`);
const reasons = reasonsNotToMerge(pullRequest, requiredChecks, newOnMain);
if (reasons.length > 0) {
  stop([`Pull request ${number} may not merge:`, ...reasons].join('\n  '));
}

const start = run('git', 'merge-base', 'origin/main', commit).trim();
const changed = contents(differentFiles(start, commit), start, commit);
const changedChecks = findChangedChecks(changed).map(({ file }) => file);
const question = confirmationNeeded(changedChecks, commit, values['accept-checks']);
if (question) stop(question);

if (values.check) {
  console.log(`Pull request ${number} may merge. Nothing was merged.`);
  process.exit();
}

// Merges only the commit that was checked. A merge commit keeps the failing-test-first history.
run('gh', 'pr', 'merge', number, '--merge', '--match-head-commit', commit);
console.log(`Merged pull request ${number} at ${commit}.`);

function stop(message: string): never {
  console.error(message);
  process.exit(1);
}
