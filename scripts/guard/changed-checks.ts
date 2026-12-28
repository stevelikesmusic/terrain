import type { Change, ChangedFile } from './changed-tests.ts';
import { isTestFile } from './test-files.ts';

const settings = [
  /^\.github\/(workflows|actions)\//,
  /^\.githooks\//,
  /(^|\/)\.git(leaks|ignore)/,
  /(^|\/)(biome|tsconfig|stryker|vite|vitest|playwright)[^/]*\.(jsonc?|[cm]?[jt]s)$/,
  /^pnpm-workspace\.yaml$/,
];

/** Changed files that decide what the checks look at or how strict they are. */
export function findChangedChecks(files: ChangedFile[]): Change[] {
  return files
    .filter(({ file, before, after }) => {
      if (/(^|\/)package\.json$/.test(file)) return commands(before) !== commands(after);
      // A new script is not part of any check until a command or another script changes to use it.
      if (file.startsWith('scripts/')) return before !== undefined && !isTestFile(file);
      return !isTestFile(file) && settings.some((pattern) => pattern.test(file));
    })
    .map(({ file }) => ({ file, title: file }));
}

const commands = (packageJson = '{}') => JSON.stringify(JSON.parse(packageJson).scripts ?? {});
