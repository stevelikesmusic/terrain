import { differentFiles, run } from '../git.ts';
import { reasonsNotToMerge } from './merge-rules.ts';

const requiredChecks = ['Code', 'Browser', 'Security', 'Mutation', 'Test guard'];

const [number, option] = process.argv.slice(2);
if (!number || !/^\d+$/.test(number) || (option && option !== '--check')) {
  console.error('Usage: pnpm merge <pull request number> [--check]');
  process.exit(1);
}

const fields = 'state,isDraft,baseRefName,mergeable,statusCheckRollup,headRefOid';
const pullRequest = JSON.parse(run('gh', 'pr', 'view', number, '--json', fields));
const commit: string = pullRequest.headRefOid;

run('git', 'fetch', '--quiet', 'origin', 'main', `pull/${number}/head`);
const newOnMain = differentFiles(`${commit}...origin/main`);

const reasons = reasonsNotToMerge(pullRequest, requiredChecks, newOnMain);
if (reasons.length > 0) {
  console.error(`Pull request ${number} may not merge:`);
  for (const reason of reasons) console.error(`  ${reason}`);
  process.exit(1);
}

if (option === '--check') {
  console.log(`Pull request ${number} may merge. Nothing was merged.`);
  process.exit();
}

// Merges only the commit that was checked. A merge commit keeps the failing-test-first history.
run('gh', 'pr', 'merge', number, '--merge', '--match-head-commit', commit);
console.log(`Merged pull request ${number} at ${commit}.`);
