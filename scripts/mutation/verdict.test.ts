import { expect, test } from 'vitest';
import { breakCode, isRejectedByTypes, type Mutant, unnoticed } from './verdict.ts';

const mutant = (status: string, changes: Partial<Mutant> = {}): Mutant => ({
  status,
  mutatorName: 'StringLiteral',
  replacement: '""',
  location: { start: { line: 1, column: 1 }, end: { line: 1, column: 2 } },
  ...changes,
});

test('code is broken exactly where Stryker broke it, on one line or across several', () => {
  const source = "const twin = 'never';\nif (a) {\n  b();\n}\nc();";
  const oneLine = { start: { line: 1, column: 14 }, end: { line: 1, column: 21 } };
  const block = { start: { line: 2, column: 8 }, end: { line: 4, column: 2 } };
  expect(breakCode(source, mutant('Survived', { location: oneLine }))).toBe(
    'const twin = "";\nif (a) {\n  b();\n}\nc();',
  );
  expect(breakCode(source, mutant('Survived', { location: block, replacement: '{}' }))).toBe(
    "const twin = 'never';\nif (a) {}\nc();",
  );
});

test('a breakage the type checker would stop needs no test', () => {
  const wrongType =
    "shared/a.ts(1,14): error TS2322: Type '\"\"' is not assignable to type 'Twin'.";
  expect(isRejectedByTypes(wrongType)).toBe(true);
});

test.each([
  ['compiles', ''],
  [
    'only leaves a name unused',
    "shared/a.ts(4,7): error TS6133: 'size' is declared but never read.",
  ],
  ['stopped the type checker itself', "error TS5083: Cannot read file 'tsconfig.base.json'."],
])('a breakage that %s still needs a test', (_, output) => {
  expect(isRejectedByTypes(output)).toBe(false);
});

test.each(['Survived', 'NoCoverage'])('a breakage marked %s went unnoticed', (status) => {
  const missed = mutant(status);
  const files = { 'shared/a.ts': { mutants: [mutant('Killed'), missed] } };
  expect(unnoticed({ files })).toEqual([{ file: 'shared/a.ts', mutant: missed }]);
});

test.each(['Pending', 'CompileError', 'SomethingNew'])(
  'a breakage that was never really tried (%s) does not count as noticed',
  (status) => {
    expect(unnoticed({ files: { 'shared/a.ts': { mutants: [mutant(status)] } } })).toHaveLength(1);
  },
);

test('breakages that a test caught, or that have a written reason, are not reported', () => {
  const mutants = ['Killed', 'Timeout', 'RuntimeError', 'Ignored'].map((status) => mutant(status));
  expect(unnoticed({ files: { 'shared/a.ts': { mutants } } })).toEqual([]);
});
