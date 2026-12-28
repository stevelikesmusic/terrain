import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { folderSize } from './folder-size.ts';

test('the download size counts every file, including those in nested folders', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'terrain-size-'));
  onTestFinished(() => rm(folder, { recursive: true }));
  await mkdir(join(folder, 'assets', 'models'), { recursive: true });
  await writeFile(join(folder, 'index.html'), 'x'.repeat(10));
  await writeFile(join(folder, 'assets', 'models', 'grazer.glb'), 'x'.repeat(200));

  expect(await folderSize(folder)).toBe(210);
});
