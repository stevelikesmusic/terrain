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
    const more = newCode.length > 3 ? ` and ${newCode.length - 3} more` : '';
    const names = newCode.slice(0, 3).join(', ') + more;
    reasons.push(`main has newer code (${names}): bring the branch up to date`);
  }

  const finished = statusCheckRollup.filter(({ status }) => status === 'COMPLETED');
  const waiting = statusCheckRollup.filter(({ status }) => status !== 'COMPLETED');
  for (const { name, status } of waiting) reasons.push(`${name}: ${status.toLowerCase()}`);

  const latest = new Map(
    finished
      .toSorted((a, b) => a.startedAt.localeCompare(b.startedAt))
      .map((check) => [check.name, check]),
  );
  const seen = new Set(statusCheckRollup.map(({ name }) => name));
  for (const name of requiredChecks) {
    if (!seen.has(name)) reasons.push(`${name}: did not run`);
  }
  for (const { name, conclusion } of latest.values()) {
    if (conclusion !== 'SUCCESS') reasons.push(`${name}: ${conclusion.toLowerCase()}`);
  }
  return reasons;
}

/** What `leader` must be asked before merging, or undefined when nothing needs confirming. */
export function confirmationNeeded(
  changedChecks: string[],
  commit: string,
  accepted: string | undefined,
): string | undefined {
  if (changedChecks.length === 0 || accepted === commit) return undefined;
  return [
    'This pull request changes the checks themselves:',
    ...changedChecks.map((file) => `  ${file}`),
    'Read those changes. If no check becomes too weak, accept them at this commit with:',
    `  --accept-checks=${commit}`,
  ].join('\n');
}
