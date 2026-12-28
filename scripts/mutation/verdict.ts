interface Position {
  line: number;
  column: number;
}

/** One way Stryker broke a rule. Lines and columns count from 1. */
export interface Mutant {
  status: string;
  mutatorName: string;
  replacement?: string;
  location: { start: Position; end: Position };
}

/** What Stryker's JSON report says about each file. */
export interface Report {
  files: Record<string, { mutants: Mutant[] }>;
}

/** The code as Stryker broke it. */
export function breakCode(source: string, { location, replacement = '' }: Mutant): string {
  const lineStarts = [0, ...[...source.matchAll(/\n/g)].map(({ index }) => index + 1)];
  const offset = ({ line, column }: Position) => (lineStarts[line - 1] ?? 0) + column - 1;
  return source.slice(0, offset(location.start)) + replacement + source.slice(offset(location.end));
}

/** Whether the type checker found a real mistake in a file, beyond a name that is no longer used. */
export function isRejectedByTypes(compilerOutput: string): boolean {
  const mistakes = compilerOutput.match(/\(\d+,\d+\): error TS\d+/g) ?? [];
  return mistakes.some((mistake) => !/TS(6133|6192|6196|6198)$/.test(mistake));
}

/** Breakages that no test caught. An unfamiliar status counts, so nothing passes by accident. */
export function unnoticed({ files }: Report): { file: string; mutant: Mutant }[] {
  const settled = ['Killed', 'Timeout', 'RuntimeError', 'Ignored'];
  return Object.entries(files).flatMap(([file, { mutants }]) =>
    mutants.filter(({ status }) => !settled.includes(status)).map((mutant) => ({ file, mutant })),
  );
}
