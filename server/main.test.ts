import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import file from '@terrain/shared/tuning/tuning.json' with { type: 'json' };
import { afterEach, beforeEach, expect, test } from 'vitest';

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'terrain-'));
});
afterEach(() => rm(folder, { recursive: true }));

/** Starts the real server with this tuning file, until it stops by itself or says where the game is. */
async function start(tuning: string) {
  const path = join(folder, 'tuning.json');
  await writeFile(path, tuning);
  const server = spawn(process.execPath, [fileURLToPath(new URL('main.ts', import.meta.url))], {
    env: { ...process.env, PORT: '0', TERRAIN_TUNING: path, TERRAIN_DATA: join(folder, 'data') },
  });
  let said = '';
  const code = await new Promise<number | null>((done) => {
    const listen = (chunk: Buffer) => {
      said += chunk;
      if (said.includes('Terrain is at')) server.kill();
    };
    server.stdout.on('data', listen);
    server.stderr.on('data', listen);
    server.on('close', done);
  });
  return { said, code };
}

const withNight = (nightSeconds: unknown) => JSON.stringify({ sky: { ...file.sky, nightSeconds } });

test('a bad number stops the server before anyone can join, and says what to fix', async () => {
  const { said, code } = await start(
    withNight({ value: -5, min: 30, max: 1800, about: 'Seconds of night.' }),
  );
  expect(code).toBe(1);
  expect(said).toContain('sky.nightSeconds is -5, but must be from 30 to 1800.');
  expect(said).not.toContain('Terrain is at');
});

test('a changed number is announced and kept in the history when the server starts', async () => {
  await start(JSON.stringify(file));
  const { said } = await start(
    withNight({ value: 31, min: 30, max: 1800, about: 'Seconds of night.' }),
  );
  const was = (file.sky.nightSeconds as { value?: number }).value;
  expect(said).toContain(`sky.nightSeconds changed from ${was} to 31`);
  expect(await readFile(join(folder, 'data', 'tuning-history.jsonl'), 'utf8')).toContain('"to":31');
});
