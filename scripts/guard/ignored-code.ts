import { comments } from './syntax.ts';
import { isTestFile, isTestingCode } from './test-files.ts';

const importsRunner = /from\s*['"](vitest|@playwright\/test)['"]/;
const importsTests =
  /import\s*(\*|\{[^}]*\b(test|it|describe|suite)\b[^}]*\})[^;]*from\s*['"](vitest|@playwright\/test)['"]/;
const importsTesting = /(from|import)\s*\(?\s*['"][^'"]*\/testing\//;

/** Why some or all of a file would escape the checks, or undefined when it would not. */
export function whyIgnored(file: string, source: string): string | undefined {
  if (comments(source, file).includes('@ts-nocheck')) return 'it switches off type checks';
  if (isTestFile(file) || /\.config\.ts$/.test(file)) return undefined;
  if ((isTestingCode(file) ? importsTests : importsRunner).test(source)) {
    return 'tests here never run, and test helpers belong in a testing folder';
  }
  if (!isTestingCode(file) && importsTesting.test(source)) {
    return 'it uses code from a testing folder, which only tests may use';
  }
  return undefined;
}
