import { execFileSync } from 'node:child_process';

export function run(command: string, ...args: string[]): string {
  return execFileSync(command, args, { encoding: 'utf8', maxBuffer: 100_000_000 });
}

/** Runs a git command that lists files. Without -z, git disguises unusual names. */
export const listFiles = (...args: string[]) =>
  run('git', ...args, '-z')
    .split('\0')
    .filter(Boolean);

/** Every file that differs. A moved file counts as both its old and new name. */
export const differentFiles = (...commits: string[]) =>
  listFiles('diff', '--name-only', '--no-renames', ...commits);

/** Where this branch left main. */
export const branchStart = () => run('git', 'merge-base', 'origin/main', 'HEAD').trim();

/** Files in the project now, including new ones that are not yet committed. */
export const projectFiles = () =>
  listFiles('ls-files', '--cached', '--others', '--exclude-standard');

/** Files that differ from the start of the branch, including work not yet committed. */
export const changedFiles = () => {
  const committedBefore = new Set(listFiles('ls-tree', '-r', '--name-only', branchStart()));
  const added = projectFiles().filter((file) => !committedBefore.has(file));
  return [...new Set([...differentFiles(branchStart()), ...added])];
};

/** The content of files at two commits, for comparing. Undefined where a file does not exist. */
export function contents(files: string[], before: string, after: string) {
  const [had, has] = [before, after].map(
    (commit) => new Set(listFiles('ls-tree', '-r', '--name-only', commit)),
  );
  const show = (commit: string, file: string) => run('git', 'show', `${commit}:${file}`);
  return files.map((file) => ({
    file,
    before: had?.has(file) ? show(before, file) : undefined,
    after: has?.has(file) ? show(after, file) : undefined,
  }));
}

/** The changed lines in the output of `git diff --unified=0`, such as `3-5`. */
export function changedLines(diff: string): string[] {
  return [...diff.matchAll(/^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)].map((hunk) => {
    const [removed, start, added] = [Number(hunk[1] ?? 1), Number(hunk[2]), Number(hunk[3] ?? 1)];
    const first = Math.max(start, 1);
    return `${first}-${first + Math.max(added || removed, 1) - 1}`;
  });
}
