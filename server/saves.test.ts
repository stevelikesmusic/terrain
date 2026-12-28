import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { openSaves, type Saves, SavesProblem } from './saves.ts';

const settings = { backUpEveryMinutes: 60, latestBackupsToKeep: 3, daysOfBackupsToKeep: 5 };
const place = { x: 1.25, z: -7.1, heading: 0.3 };
const elsewhere = { x: 90, z: 80, heading: -2 };

let folder: string;
const opened: Saves[] = [];
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'terrain-'));
});
afterEach(async () => {
  for (const saves of opened.splice(0)) saves.close();
  await rm(folder, { recursive: true });
});

function open(upgrades?: string[], from = folder) {
  const saves = openSaves(from, settings, upgrades);
  opened.push(saves);
  return saves;
}
function reopen(upgrades?: string[]) {
  opened.pop()?.close();
  return open(upgrades);
}
const backups = () => readdir(join(folder, 'backups')).catch((): string[] => []);
/** Opens a copy of a backup as the saved game of a folder of its own, as someone restoring it would. */
async function restore(backup: string) {
  const restored = await mkdtemp(join(folder, 'restored-'));
  await writeFile(join(restored, 'terrain.db'), await readFile(join(folder, 'backups', backup)));
  return open(undefined, restored);
}

test('places are still there after closing and opening again', () => {
  open().savePlaces(
    new Map([
      ['one', place],
      ['two', elsewhere],
    ]),
  );
  const saves = reopen();
  expect(saves.placeOf('one')).toEqual(place);
  expect(saves.placeOf('two')).toEqual(elsewhere);
  expect(saves.placeOf('three')).toBeUndefined();
});

test('the latest place replaces the one before', () => {
  const saves = open();
  saves.savePlaces(new Map([['one', place]]));
  saves.savePlaces(new Map([['one', elsewhere]]));
  expect(saves.placeOf('one')).toEqual(elsewhere);
});

test('a save that fails halfway changes nothing', () => {
  const saves = open();
  saves.savePlaces(new Map([['one', place]]));
  const broken = new Map([
    ['one', elsewhere],
    ['two', { ...place, x: Number.NaN }],
  ]);
  expect(() => saves.savePlaces(broken)).toThrow();
  expect(saves.placeOf('one')).toEqual(place);
  saves.savePlaces(new Map([['one', elsewhere]]));
  expect(saves.placeOf('one')).toEqual(elsewhere);
});

describe('a saved game that cannot be used is refused and left alone', () => {
  test('because another server is using it', () => {
    open();
    expect(() => openSaves(folder, settings)).toThrow(SavesProblem);
  });

  test('because the file is damaged', async () => {
    const damaged = 'This was a saved game once. '.repeat(100);
    await writeFile(join(folder, 'terrain.db'), damaged);
    expect(() => openSaves(folder, settings)).toThrow(SavesProblem);
    expect(await readFile(join(folder, 'terrain.db'), 'utf8')).toBe(damaged);
  });

  test('because a newer version of the game made it', () => {
    const first = 'CREATE TABLE first (a)';
    open([first, 'CREATE TABLE second (a)']);
    expect(() => reopen([first])).toThrow(SavesProblem);
  });
});

describe('upgrading the save format', () => {
  const first = "CREATE TABLE toys (name TEXT); INSERT INTO toys VALUES ('ball')";
  const second = "ALTER TABLE toys ADD COLUMN colour TEXT DEFAULT 'red'";
  const third = "UPDATE toys SET colour = 'very ' || colour";
  const toys = (file: string) => {
    const database = new DatabaseSync(join(folder, file), { readOnly: true });
    const rows = database
      .prepare('SELECT * FROM toys')
      .all()
      .map((row) => ({ ...row }));
    database.close();
    return rows;
  };
  const finish = () => opened.pop()?.close();

  test('runs only the steps this saved game has not had, in order', () => {
    open([first]);
    reopen([first, second, third]);
    reopen([first, second, third]);
    finish();
    expect(toys('terrain.db')).toEqual([{ name: 'ball', colour: 'very red' }]);
  });

  test('that fails leaves the saved game as it was', () => {
    open([first]);
    expect(() => reopen([first, second, 'nonsense'])).toThrow();
    expect(toys('terrain.db')).toEqual([{ name: 'ball' }]);
  });

  test('first makes a backup of the old one', async () => {
    open([first]);
    expect(await backups()).toEqual([]);
    reopen([first, second]);
    finish();
    const [backup] = await backups();
    expect(toys(join('backups', backup ?? 'none'))).toEqual([{ name: 'ball' }]);
  });
});

describe('backups', () => {
  const start = Date.UTC(2030, 0, 1);
  const hours = (count: number) => new Date(start + count * 3_600_000);

  test('a backup can be used as the saved game', async () => {
    const saves = open();
    saves.savePlaces(new Map([['one', place]]));
    saves.backUpIfDue(hours(0));
    saves.savePlaces(new Map([['one', elsewhere]]));
    const [backup] = await backups();
    expect((await restore(backup ?? 'none')).placeOf('one')).toEqual(place);
  });

  test('are made when due, however often the server restarts', async () => {
    open().backUpIfDue(hours(0));
    reopen().backUpIfDue(hours(0.5));
    expect(await backups()).toHaveLength(1);
    reopen().backUpIfDue(hours(1));
    expect(await backups()).toHaveLength(2);
  });

  test('old ones make way, keeping the newest few and one for each recent day', async () => {
    const saves = open();
    for (let hour = 0; hour < 24 * 10; hour++) {
      saves.savePlaces(new Map([['one', { ...place, x: hour }]]));
      saves.backUpIfDue(hours(hour));
    }
    const kept = await Promise.all(
      (await backups()).map(async (b) => (await restore(b)).placeOf('one')?.x),
    );
    // Hour 239 is the last. The day before it ended at hour 215, and so on back.
    expect(kept.toSorted((a = 0, b = 0) => a - b)).toEqual([143, 167, 191, 215, 237, 238, 239]);
  });

  test('a backup dated in the future, after the clock was wrong, does not stop new ones', async () => {
    const saves = open();
    saves.backUpIfDue(hours(10_000));
    saves.backUpIfDue(hours(0));
    saves.backUpIfDue(hours(0.1));
    expect(await backups()).toHaveLength(2);
    saves.backUpIfDue(hours(1));
    expect(await backups()).toHaveLength(3);
  });

  test('one cut short by a crash does not get in the way', async () => {
    open().backUpIfDue(hours(0));
    const [backup] = await backups();
    await writeFile(join(folder, 'backups', `${backup}.part`), 'half a backup');
    await rm(join(folder, 'backups', backup ?? 'none'));
    reopen().backUpIfDue(hours(0));
    expect(await backups()).toEqual([backup]);
  });
});
