/** Whether Vitest or Playwright would run this file. */
export function isTestFile(file: string): boolean {
  return /\.(test|spec)\.ts$/.test(file);
}
