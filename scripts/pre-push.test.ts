import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { beforeEach, expect, onTestFinished, test } from 'vitest';

let folder: string;

function git(...args: string[]) {
  const identity = ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid'];
  return spawnSync('git', [...identity, ...args], { cwd: folder, encoding: 'utf8' });
}

function commit(file: string) {
  mkdirSync(dirname(join(folder, file)), { recursive: true });
  writeFileSync(join(folder, file), `${Math.random()}`);
  git('add', '-A');
  git('commit', '-m', file);
}

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'terrain-push-'));
  onTestFinished(() => rmSync(folder, { recursive: true }));
  git('init', '--initial-branch=main');
  git('init', '--bare', 'remote.git');
  git('remote', 'add', 'origin', join(folder, 'remote.git'));
  writeFileSync(join(folder, '.gitignore'), 'remote.git\n.githooks\n');
  commit('server/app.ts');
  git('push', 'origin', 'main');
  cpSync(join(import.meta.dirname, '../.githooks'), join(folder, '.githooks'), { recursive: true });
  git('config', 'core.hooksPath', '.githooks');
});

test('code cannot be pushed straight to main', () => {
  commit('server/app.ts');
  const push = git('push', 'origin', 'main');
  expect(push.status).not.toBe(0);
  expect(push.stderr).toContain('server/app.ts');
});

test('code cannot be hidden among documents or pushed from another branch name', () => {
  git('switch', '-c', 'f1');
  commit('server/app.ts');
  commit('docs/plan.md');
  expect(git('push', 'origin', 'f1:main').status).not.toBe(0);
});

test('code cannot be removed from main by moving it into the documents', () => {
  git('mv', 'server/app.ts', 'plan.md');
  git('commit', '-m', 'move');
  expect(git('push', 'origin', 'main').status).not.toBe(0);
});

test('main cannot be deleted', () => {
  git('--git-dir=remote.git', 'config', 'receive.denyDeleteCurrent', 'ignore');
  expect(git('push', 'origin', ':main').status).not.toBe(0);
});

test('documents can be pushed straight to main', () => {
  commit('docs/plan.md');
  commit('hub/index.html');
  commit('CLAUDE.md');
  expect(git('push', 'origin', 'main').status).toBe(0);
});

test('code can be pushed to any other branch', () => {
  git('switch', '-c', 'f1');
  commit('server/app.ts');
  expect(git('push', 'origin', 'f1').status).toBe(0);
});
