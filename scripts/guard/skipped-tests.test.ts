import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';

const vitest = join(import.meta.dirname, '../../node_modules/vitest/vitest.mjs');

/** Writes a test file somewhere. If this run is stopped, nobody clears it away. */
async function exampleOf(source: string) {
  const folder = await mkdtemp(join(import.meta.dirname, 'tmp-'));
  onTestFinished(() => rm(folder, { recursive: true }));
  const file = join(folder, 'example.test.ts');
  await writeFile(file, `import { expect, test } from 'vitest';\n${source}`);
  return { folder, file };
}

/** Runs a test file under this project's real settings and reports whether the run was accepted. */
async function isAccepted(source: string, ...options: string[]) {
  const { file } = await exampleOf(source);
  return new Promise<boolean>((done) => {
    execFile(process.execPath, [vitest, 'run', file, ...options], (error) => done(!error));
  });
}

const passing = "test('passes', () => { expect(1 + 1).toBe(2); });";

test('a run where every test ran and checked something is accepted', async () => {
  expect(await isAccepted(passing)).toBe(true);
});

test.each([
  ['skipped', "test.skip('later', () => { expect(1 + 1).toBe(2); });"],
  ['skipped while running', "test('later', ({ skip }) => { skip(); });"],
  ['left as a to-do', "test.todo('later');"],
  ['focused, hiding the others', "test.only('mine', () => { expect(1 + 1).toBe(2); });"],
  ['expected to fail', "test.fails('broken', () => { expect(1 + 1).toBe(3); });"],
  ['without an assertion', "test('empty', () => {});"],
])('a run with a test that is %s is refused', async (_, source) => {
  expect(await isAccepted(`${passing}\n${source}`)).toBe(false);
});

test('running one test by name while developing is accepted', async () => {
  const other = "test('other', () => { expect(1 + 1).toBe(2); });";
  expect(await isAccepted(`${passing}\n${other}`, '--testNamePattern=passes')).toBe(true);
});

test('what a stopped run leaves behind is not among the tests of the next one', async () => {
  const { file } = await exampleOf(`${passing}\ntest.skip('later', () => {});`);
  const found = await new Promise<string>((done) => {
    const project = join(import.meta.dirname, '../..');
    execFile(process.execPath, [vitest, 'list', '--filesOnly'], { cwd: project }, (_, said) =>
      done(said),
    );
  });
  expect(found).toContain(basename(import.meta.filename));
  expect(found).not.toContain(basename(file));
});
