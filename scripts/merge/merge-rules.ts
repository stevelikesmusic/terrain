import { isDocument } from '../documents.ts';

export interface Check {
  name: string;
  status: string;
  conclusion: string;
  startedAt: string;
}

/** The parts of `gh pr view --json` that decide whether a pull request may merge. */
export interface PullRequest {
  state: string;
  isDraft: boolean;
  baseRefName: string;
  mergeable: string;
  statusCheckRollup: Check[];
}

export function reasonsNotToMerge(
  pullRequest: PullRequest,
  requiredChecks: string[],
  newOnMain: string[],
): string[] {
  const { state, isDraft, baseRefName, mergeable, statusCheckRollup } = pullRequest;
  const reasons: string[] = [];

  if (state !== 'OPEN') reasons.push(`it is ${state.toLowerCase()}`);
  if (isDraft) reasons.push('it is a draft');
  if (baseRefName !== 'main') reasons.push(`it targets ${baseRefName}, not main`);
  if (mergeable !== 'MERGEABLE') reasons.push(`mergeable: ${mergeable.toLowerCase()}`);

  // Checks run only on pull requests, so code that joined main since then was never tested with this.
  const newCode = newOnMain.filter((file) => !isDocument(file));
  if (newCode.length > 0) {
    reasons.push(`main has newer code (${newCode.join(', ')}): bring the branch up to date`);
  }

  const latest = new Map(
    statusCheckRollup
      .toSorted((a, b) => a.startedAt.localeCompare(b.startedAt))
      .map((check) => [check.name, check]),
  );
  for (const name of new Set([...requiredChecks, ...latest.keys()])) {
    const check = latest.get(name);
    if (!check) reasons.push(`${name}: did not run`);
    else if (check.conclusion !== 'SUCCESS') {
      reasons.push(`${name}: ${(check.conclusion || check.status).toLowerCase()}`);
    }
  }
  return reasons;
}
