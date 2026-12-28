import { spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { breakCode, isRejectedByTypes, type Mutant } from './verdict.ts';

/** Keeps only the breakages that the type checker would let through. Works on a copy of `shared`. */
export function allowedByTypes(missed: { file: string; mutant: Mutant }[]) {
  if (missed.length === 0) return [];
  mkdirSync('.stryker-tmp', { recursive: true });
  const copy = mkdtempSync('.stryker-tmp/types-');
  try {
    cpSync('tsconfig.base.json', join(copy, 'tsconfig.base.json'));
    cpSync('shared', join(copy, 'shared'), {
      recursive: true,
      filter: (path) => !path.includes('node_modules'),
    });
    symlinkSync(resolve('shared/node_modules'), join(copy, 'shared/node_modules'));

    const untouched = checkTypes(copy);
    if (untouched) throw new Error(`Fix the types first:\n${untouched}`);

    return missed.filter(({ file, mutant }) => {
      const source = readFileSync(file, 'utf8');
      writeFileSync(join(copy, file), breakCode(source, mutant));
      const output = checkTypes(copy);
      writeFileSync(join(copy, file), source);
      return !isRejectedByTypes(output);
    });
  } finally {
    rmSync(copy, { recursive: true });
  }
}

function checkTypes(folder: string): string {
  const { stdout, error } = spawnSync('tsc', ['-p', join(folder, 'shared'), '--pretty', 'false'], {
    encoding: 'utf8',
  });
  if (error) throw error;
  return stdout.trim();
}
