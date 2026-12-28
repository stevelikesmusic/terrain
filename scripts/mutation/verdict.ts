import type { Report } from './unbroken.ts';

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

export function breakCode(source: string, _mutant: Mutant): string {
  return source;
}

export function isRejectedByTypes(_compilerOutput: string): boolean {
  return false;
}

export function unnoticed(_report: Report): { file: string; mutant: Mutant }[] {
  return [];
}
