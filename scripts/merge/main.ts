import { lines, run } from '../git.ts';
import { reasonsNotToMerge } from './merge-rules.ts';

const requiredChecks = ['Code', 'Browser', 'Security', 'Mutation', 'Test guard'];

const number = process.argv[2];
if (!number || !/^\d+$/.test(number)) {
  console.error('Usage: pnpm merge <pull request number>');
  process.exit(1);
}

const fields = 'state,isDraft,baseRefName,mergeable,statusCheckRollup,headRefOid';
const pullRequest = JSON.parse(run('gh', 'pr', 'view', number, '--json', fields));
const commit: string = pullRequest.headRefOid;

run('git', 'fetch', '--quiet', 'origin', 'main', `pull/${number}/head`);
const newOnMain = lines(run('git', 'diff', '--name-only', `${commit}...origin/main`));

const reasons = reasonsNotToMerge(pullRequest, requiredChecks, newOnMain);
if (reasons.length > 0) {
  console.error(`Pull request ${number} may not merge:`);
  for (const reason of reasons) console.error(`  ${reason}`);
  process.exit(1);
}

// Merges only the commit that was checked. A merge commit keeps the failing-test-first history.
run('gh', 'pr', 'merge', number, '--merge', '--match-head-commit', commit);
console.log(`Merged pull request ${number} at ${commit}.`);
