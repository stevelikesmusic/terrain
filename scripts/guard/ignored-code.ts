import { isTestFile, isTestingCode } from './test-files.ts';

const importsTests =
  /import\s*\{[^}]*\b(test|it|describe|suite)\b[^}]*\}\s*from\s*['"](vitest|@playwright\/test)['"]/;

const importsTesting = /(from|import)\s*\(?\s*['"][^'"]*\/testing\//;

/** Why some or all of a file would escape the checks, or undefined when it would not. */
export function whyIgnored(file: string, source: string): string | undefined {
  if (/^\s*\/[/*]\s*@ts-nocheck/m.test(source)) return 'it switches off type checks';
  if (!isTestFile(file) && importsTests.test(source)) return 'its name means its tests never run';
  if (!isTestFile(file) && !isTestingCode(file) && importsTesting.test(source)) {
    return 'it uses code from a testing folder, which only tests may use';
  }
  return undefined;
}
