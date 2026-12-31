import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { openSaves, UPGRADES } from './saves.ts';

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

test('a game saved before grass could be eaten opens with what it had, and keeps bites from then on', () => {
  const all = [...UPGRADES];
  const before = openSaves(folder, settings, all.slice(0, -1));
  before.savePicked([{ plant: 3, fruit: 1, due: 5000 }]);
  before.close();
  const after = openSaves(folder, settings);
  expect(after.picked()).toEqual([{ plant: 3, fruit: 1, due: 5000 }]);
  expect(after.browsed()).toEqual([]);
  const bites = [
    { source: 'grass', at: 7, part: 0, due: 5000 },
    { source: 'tree', at: 7, part: 0, due: 6000 },
  ];
  after.saveBrowsed(bites);
  after.close();
  const again = openSaves(folder, settings);
  expect(again.browsed()).toEqual(bites);
  again.close();
});
