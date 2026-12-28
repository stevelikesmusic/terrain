import { isTestingCode } from '../guard/test-files.ts';

/** The rules in `shared` whose code or tests changed. Their tests must notice when they break. */
export function filesToMutate(changed: string[], existing: string[]): string[] {
  const rules = changed
    .filter((file) => file.startsWith('shared/') && file.endsWith('.ts'))
    .map((file) => file.replace(/\.(test|spec)\.ts$/, '.ts'))
    .filter((file) => existing.includes(file) && !isTestingCode(file));
  return [...new Set(rules)];
}
