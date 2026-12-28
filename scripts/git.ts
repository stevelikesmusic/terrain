import { execFileSync } from 'node:child_process';

export function run(command: string, ...args: string[]): string {
  return execFileSync(command, args, { encoding: 'utf8', maxBuffer: 100_000_000 });
}

export const lines = (text: string) => text.split('\n').filter(Boolean);

/** Runs a git command that lists files. */
export const listFiles = (...args: string[]) => lines(run('git', ...args));

/** Where this branch left main. */
export const branchStart = () => run('git', 'merge-base', 'origin/main', 'HEAD').trim();

/** Files that differ from the start of the branch, including work not yet committed. */
export const changedFiles = () =>
  lines(run('git', 'diff', '--name-only', '--no-renames', branchStart()));
