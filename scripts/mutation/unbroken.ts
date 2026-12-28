import { type Node, parse } from '../guard/syntax.ts';
import type { Mutant } from './verdict.ts';

/** What Stryker's JSON report says about each file. */
export interface Report {
  files: Record<string, { mutants: Mutant[] }>;
}

/** Rules that Stryker found no way to break, so their tests proved nothing. */
export function findUnbroken(files: string[], report: Report): string[] {
  return files.filter((file) => !report.files[file]?.mutants.length);
}

/** Whether a file does anything, rather than only describing types or passing on other files. */
export function hasRules(source: string): boolean {
  return parse(source, 'rule.ts').some((statement: Node) => {
    if (statement.type === 'ImportDeclaration' || statement.source) return false;
    const declared = (statement.declaration as Node | undefined) ?? statement;
    return !/^TS(Interface|TypeAlias)Declaration$/.test(declared.type);
  });
}
