import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { openSaves } from './saves.ts';

const settings = { backUpEveryMinutes: 60, latestBackupsToKeep: 1, daysOfBackupsToKeep: 1 };
let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'terrain-'));
});
afterEach(() => rm(folder, { recursive: true }));

test('a saved game keeps the fruit that is picked, and forgets what has grown again', () => {
  const picked = [
    { plant: 3, fruit: 1, due: 5000 },
    { plant: 3, fruit: 2, due: 6000 },
  ];
  const before = openSaves(folder, settings);
  expect(before.picked()).toEqual([]);
  before.savePicked(picked);
  before.close();
  const after = openSaves(folder, settings);
  expect(after.picked()).toEqual(picked);
  after.savePicked(picked.slice(1));
  expect(after.picked()).toEqual(picked.slice(1));
  after.close();
});
