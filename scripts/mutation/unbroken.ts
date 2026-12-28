/** What Stryker's JSON report says about each file. */
export interface Report {
  files: Record<string, { mutants: unknown[] }>;
}

/** Rules that Stryker found no way to break, so their tests proved nothing. */
export function findUnbroken(
  _rules: { file: string; source: string }[],
  _report: Report,
): string[] {
  return [];
}
