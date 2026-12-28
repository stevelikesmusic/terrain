import { mkdir, mkdtemp, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, expect, onTestFinished, test } from 'vitest';
import { checkDownload } from './download-size.ts';

let game: string;

async function addFile(name: string, megabytes: number) {
  await writeFile(join(game, name), '');
  await truncate(join(game, name), megabytes * 1_000_000);
}

beforeEach(async () => {
  game = await mkdtemp(join(tmpdir(), 'terrain-size-'));
  onTestFinished(() => rm(game, { recursive: true }));
  await mkdir(join(game, 'assets', 'models'), { recursive: true });
});

test('a game of just under 30 MB may ship', async () => {
  await addFile('index.html', 0);
  await addFile('assets/models/grazer.glb', 29.9);
  expect(await checkDownload(game)).toEqual({ ok: true, message: '29.90 MB of 30 MB' });
});

test('a game over 30 MB is refused, counting files in every folder', async () => {
  await addFile('index.html', 0.1);
  await addFile('assets/sounds.bin', 15);
  await addFile('assets/models/grazer.glb', 15);
  expect(await checkDownload(game)).toEqual({ ok: false, message: '30.10 MB of 30 MB' });
});

test('a folder without a built game is refused', async () => {
  expect(await checkDownload(game)).toEqual({ ok: false, message: 'there is no built game' });
});
