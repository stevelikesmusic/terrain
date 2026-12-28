import { isTestFile, isTestingCode } from '../guard/test-files.ts';

/**
 * The rules in `shared` to break on purpose, as Stryker wants them: `file.ts` or `file.ts:3-5`.
 * A changed rule is broken where it changed. A changed test must still protect the whole rule.
 */
export function whatToMutate(
  changed: string[],
  existing: string[],
  /** Undefined for a new file. */
  changedLines: (file: string) => string[] | undefined,
): string[] {
  const code = changed.filter((file) => file.startsWith('shared/') && file.endsWith('.ts'));
  const testedRules = code
    .filter(isTestFile)
    .map((file) => file.replace(/\.(test|spec)\.ts$/, '.ts'));
  const rules = new Set([...code.filter((file) => !isTestFile(file)), ...testedRules]);

  return [...rules]
    .filter((rule) => existing.includes(rule) && !isTestingCode(rule))
    .flatMap((rule) => {
      const lines = testedRules.includes(rule) ? undefined : changedLines(rule);
      return lines ? lines.map((range) => `${rule}:${range}`) : [rule];
    });
}
