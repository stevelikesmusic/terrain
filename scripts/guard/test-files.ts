/** Whether Vitest or Playwright runs this file. Matches the folders in their settings. */
export function isTestFile(file: string): boolean {
  if (/^(docs|hub)\//.test(file)) return false;
  return /^e2e\/.*\.[cm]?[jt]sx?$/.test(file) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(file);
}
