import { type Node, parse } from '../guard/syntax.ts';

/** What Stryker's JSON report says about each file. */
export interface Report {
  files: Record<string, { mutants: unknown[] }>;
}

/** Rules that Stryker found no way to break, so their tests proved nothing. */
export function findUnbroken(rules: { file: string; source: string }[], report: Report): string[] {
  return rules
    .filter(
      ({ file, source }) =>
        parse(source, file).some(runsCode) && !report.files[file]?.mutants.length,
    )
    .map(({ file }) => file);
}

function runsCode(statement: Node): boolean {
  if (statement.type === 'ImportDeclaration' || statement.source) return false;
  const declared = (statement.declaration as Node | undefined) ?? statement;
  return !/^TS(Interface|TypeAlias)Declaration$/.test(declared.type);
}
