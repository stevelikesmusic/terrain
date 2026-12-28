import { asTestCall, descendants, meaning, type Node, parse } from './syntax.ts';
import { isTestingCode } from './test-files.ts';

export interface ChangedFile {
  file: string;
  /** The file's content, or undefined when it did not exist. */
  before: string | undefined;
  after: string | undefined;
}

/** Something that needs a reason in the pull request. */
export interface Change {
  file: string;
  title: string;
}

interface Test {
  title: string;
  /** Titles of the groups around it, then its own. */
  path: string;
  meaning: string;
  rows: string[];
}

interface TestFile {
  tests: Test[];
  /** Everything around the tests: imports, shared values, helpers, hooks and mocks. */
  setup: { group: string; meaning: string; affectsOthers: boolean }[];
}

/**
 * Existing tests that were changed, removed or switched off, and existing setup that was altered.
 * New tests, new cases in a table, formatting and comments are not changes.
 */
export function findChangedTests(files: ChangedFile[]): Change[] {
  const read = files.map(({ file, before, after }) => ({
    file,
    isNew: before === undefined,
    before: readTestFile(before ?? '', file),
    after: after === undefined ? undefined : readTestFile(after, file),
  }));
  const testsAfter = read.flatMap(({ after }) => after?.tests ?? []);

  return read.flatMap(({ file, isNew, before, after }) => {
    const changed = before.tests
      .filter((test) => !(after?.tests ?? testsAfter).some((other) => stillCovers(other, test)))
      .map(({ title }) => ({ file, title }));
    const isKept = before.tests.length > changed.length;
    const hasOldTests = before.tests.length > 0 || (!isNew && isTestingCode(file));
    // A moved file always needs a reason, because its tests may now use other code.
    const setupChanged = after ? hasOldTests && isSetupChanged(before, after) : isKept;
    return setupChanged ? [...changed, { file, title: `setup in ${file}` }] : changed;
  });
}

function stillCovers(after: Test, before: Test): boolean {
  return (
    after.path === before.path &&
    after.meaning === before.meaning &&
    before.rows.every((row) => after.rows.includes(row))
  );
}

function isSetupChanged(before: TestFile, after: TestFile): boolean {
  const has = (file: TestFile, item: TestFile['setup'][number]) =>
    file.setup.some((other) => other.group === item.group && other.meaning === item.meaning);
  const groups = new Set(['', ...before.tests.map(({ path }) => groupOf(path))]);

  const removed = before.setup.some((item) => !has(after, item));
  const added = after.setup.some(
    (item) => item.affectsOthers && groups.has(item.group) && !has(before, item),
  );
  return removed || added;
}

const separator = '\n';
const groupOf = (path: string) => path.split(separator).slice(0, -1).join(separator);

function readTestFile(source: string, file: string): TestFile {
  const found: TestFile = { tests: [], setup: [] };

  function read(statements: Node[], group: string[], callees: string) {
    for (const statement of statements) {
      const call = asTestCall(statement, source);
      if (call?.kind === 'group') {
        const around = callees + call.callee + meaning(call.rows);
        read(call.body, [...group, call.title], around);
      } else if (call) {
        found.tests.push({
          title: call.title,
          path: [...group, call.title].join(separator),
          meaning: callees + call.callee + meaning(call.call.arguments),
          rows: call.rows.map(meaning),
        });
      } else {
        const affectsOthers = group.length > 0 || !isHarmlessWhenAdded(statement);
        for (const part of setupParts(statement)) {
          found.setup.push({ group: group.join(separator), meaning: part, affectsOthers });
        }
      }
    }
  }

  read(parse(source, file), [], '');
  return found;
}

/** A new named import or value cannot affect existing tests, unless it sets up a mock or hook. */
function isHarmlessWhenAdded(statement: Node): boolean {
  if (!/Declaration$/.test(statement.type) || isBareImport(statement)) return false;
  const hooks = /^(vi|(before|after)(Each|All))$/;
  return !descendants(statement).some(({ name }) => hooks.test(String(name)));
}

const isBareImport = ({ type, specifiers }: Node) =>
  type === 'ImportDeclaration' && !(specifiers as Node[]).length;

/** Splits an import into one part per name, so importing something more is not a change. */
function setupParts(statement: Node): string[] {
  const names = statement.specifiers as Node[] | undefined;
  if (statement.type !== 'ImportDeclaration' || !names?.length) return [meaning(statement)];
  return names.map((name) => meaning([name, statement.source]));
}
