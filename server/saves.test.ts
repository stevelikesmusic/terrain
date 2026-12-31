import {
  copyFile,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  truncate,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { saveDesign } from '@terrain/shared/design/save.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { strider } from '@terrain/shared/testing/examples.ts';
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import { keepBackingUp } from './backups.ts';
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
/** Opens a new game with two players in it. */
function openWithPlayers() {
  const saves = open();
  return { saves, one: saves.addPlayer('One'), two: saves.addPlayer('Two') };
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
  const { saves: before, one, two } = openWithPlayers();
  before.savePlaces(
    new Map([
      [one, place],
      [two, elsewhere],
    ]),
  );
  const saves = reopen();
  expect(saves.placeOf(one)).toEqual(place);
  expect(saves.placeOf(two)).toEqual(elsewhere);
  expect(saves.placeOf('three')).toBeUndefined();
});

test('the latest place replaces the one before', () => {
  const { saves, one } = openWithPlayers();
  saves.savePlaces(new Map([[one, place]]));
  saves.savePlaces(new Map([[one, elsewhere]]));
  expect(saves.placeOf(one)).toEqual(elsewhere);
});

test('a save that fails halfway changes nothing', () => {
  const { saves, one, two } = openWithPlayers();
  saves.savePlaces(new Map([[one, place]]));
  const broken = new Map([
    [one, elsewhere],
    [two, { ...place, x: Number.NaN }],
  ]);
  expect(() => saves.savePlaces(broken)).toThrow();
  expect(saves.placeOf(one)).toEqual(place);
  saves.savePlaces(new Map([[one, elsewhere]]));
  expect(saves.placeOf(one)).toEqual(elsewhere);
});

describe('creatures', () => {
  test('are still there, exactly as they were, after closing and opening again', () => {
    const { saves: before, one, two } = openWithPlayers();
    expect(before.saveCreature(one, starter)).toBe(true);
    expect(before.saveCreature(one, strider)).toBe(true);
    const saves = reopen();
    expect(saves.creatureOf(one)).toEqual(strider);
    expect(saves.creatureOf(two)).toBeUndefined();
  });

  test('are not saved for someone who is no player', () => {
    const saves = open();
    expect(saves.saveCreature('gone', starter)).toBe(false);
    expect(saves.creatureOf('gone')).toBeUndefined();
  });

  test('that cannot be read are left as they are, and their player can still play', () => {
    const complaint = vi.spyOn(console, 'error').mockImplementation(() => {});
    onTestFinished(() => complaint.mockRestore());
    const { saves: before, one } = openWithPlayers();
    before.saveCreature(one, starter);
    opened.pop()?.close();
    const designs = (change = '') => {
      const file = new DatabaseSync(join(folder, 'terrain.db'));
      file.exec(change);
      const found = file.prepare('SELECT design FROM creatures').all();
      file.close();
      return found.map(({ design }) => design);
    };
    expect(designs(`UPDATE creatures SET design = 'broken'`)).toEqual(['broken']);
    expect(open().creatureOf(one)).toBeUndefined();
    expect(complaint).toHaveBeenCalledWith(expect.stringContaining('cannot be read'));
    opened.pop()?.close();
    expect(designs()).toEqual(['broken']);
  });

  test('can be made in a game that was saved before there were any, where everyone keeps their place', () => {
    // The format as it was then, written out so that it stays as it was.
    open([
      'CREATE TABLE places (player TEXT PRIMARY KEY, x REAL NOT NULL, z REAL NOT NULL, heading REAL NOT NULL) STRICT, WITHOUT ROWID',
      'CREATE TABLE players (id TEXT PRIMARY KEY, nickname TEXT NOT NULL, name TEXT NOT NULL UNIQUE) STRICT, WITHOUT ROWID',
    ]);
    opened.pop()?.close();
    const old = new DatabaseSync(join(folder, 'terrain.db'));
    old.exec(`INSERT INTO players VALUES ('a1', 'Fern', 'fern');
      INSERT INTO places VALUES ('a1', 1.25, -7.1, 0.3)`);
    old.close();
    const saves = open();
    expect(saves.placeOf('a1')).toEqual(place);
    expect(saves.creatureOf('a1')).toBeUndefined();
    expect(saves.saveCreature('a1', strider)).toBe(true);
    expect(saves.creatureOf('a1')).toEqual(strider);
  });
});

describe('water', () => {
  test('is still there after closing and opening again, and only for players', () => {
    const { saves: before, one, two } = openWithPlayers();
    before.saveWater(new Map([[one, { share: 0.4, thirst: 0.2 }]]));
    before.saveWater(
      new Map([
        [one, { share: 0.3, thirst: 0.25 }],
        ['gone', { share: 0.5, thirst: 0 }],
      ]),
    );
    const saves = reopen();
    expect(saves.waterOf(one)).toEqual({ share: 0.3, thirst: 0.25 });
    expect(saves.waterOf(two)).toBeUndefined();
    expect(saves.waterOf('gone')).toBeUndefined();
  });

  test('is removed with everything else when its player is erased', () => {
    const { saves, one, two } = openWithPlayers();
    saves.saveWater(
      new Map([
        [one, { share: 0.4, thirst: 0 }],
        [two, { share: 0.6, thirst: 0 }],
      ]),
    );
    saves.erase([one]);
    expect(saves.waterOf(one)).toBeUndefined();
    expect(saves.waterOf(two)).toEqual({ share: 0.6, thirst: 0 });
  });

  test('is full in a game that was saved before there was any, which opens with everything in it', () => {
    // The format as it was then, written out so that it stays as it was.
    open([
      'CREATE TABLE places (player TEXT PRIMARY KEY, x REAL NOT NULL, z REAL NOT NULL, heading REAL NOT NULL) STRICT, WITHOUT ROWID',
      'CREATE TABLE players (id TEXT PRIMARY KEY, nickname TEXT NOT NULL, name TEXT NOT NULL UNIQUE) STRICT, WITHOUT ROWID',
      'CREATE TABLE creatures (player TEXT PRIMARY KEY, design TEXT NOT NULL) STRICT, WITHOUT ROWID',
    ]);
    opened.pop()?.close();
    const old = new DatabaseSync(join(folder, 'terrain.db'));
    old.exec(`INSERT INTO players VALUES ('a1', 'Fern', 'fern');
      INSERT INTO places VALUES ('a1', 1.25, -7.1, 0.3)`);
    old.close();
    const saves = open();
    expect(saves.placeOf('a1')).toEqual(place);
    // No water saved is a full creature.
    expect(saves.waterOf('a1')).toBeUndefined();
    saves.saveWater(new Map([['a1', { share: 0.5, thirst: 0 }]]));
    expect(saves.waterOf('a1')).toEqual({ share: 0.5, thirst: 0 });
  });
});

describe('growing up', () => {
  test('is still as far along after closing and opening again, and only for players', () => {
    const { saves: before, one, two } = openWithPlayers();
    before.saveGrowth(new Map([[one, 0.2]]));
    before.saveGrowth(
      new Map([
        [one, 0.3],
        ['gone', 0.5],
      ]),
    );
    const saves = reopen();
    expect(saves.growthOf(one)).toBe(0.3);
    // This one has yet to hatch.
    expect(saves.growthOf(two)).toBeUndefined();
    expect(saves.growthOf('gone')).toBeUndefined();
  });

  test('is removed with everything else when its player is erased', () => {
    const { saves, one, two } = openWithPlayers();
    saves.saveGrowth(
      new Map([
        [one, 0.4],
        [two, 0.6],
      ]),
    );
    saves.erase([one]);
    expect(saves.growthOf(one)).toBeUndefined();
    expect(saves.growthOf(two)).toBe(0.6);
  });

  test('is over for every creature from before there was any, and yet to begin for who never had one', () => {
    // The format as it was then, written out so that it stays as it was.
    open([
      'CREATE TABLE places (player TEXT PRIMARY KEY, x REAL NOT NULL, z REAL NOT NULL, heading REAL NOT NULL) STRICT, WITHOUT ROWID',
      'CREATE TABLE players (id TEXT PRIMARY KEY, nickname TEXT NOT NULL, name TEXT NOT NULL UNIQUE) STRICT, WITHOUT ROWID',
      'CREATE TABLE creatures (player TEXT PRIMARY KEY, design TEXT NOT NULL) STRICT, WITHOUT ROWID',
      'CREATE TABLE water (player TEXT PRIMARY KEY, share REAL NOT NULL, thirst REAL NOT NULL) STRICT, WITHOUT ROWID',
    ]);
    opened.pop()?.close();
    const old = new DatabaseSync(join(folder, 'terrain.db'));
    old.exec(`INSERT INTO players VALUES
        ('a1', 'Fern', 'fern'), ('b2', 'Moss', 'moss'), ('c3', 'Reed', 'reed'), ('d4', 'Ash', 'ash');
      INSERT INTO places VALUES ('a1', 1.25, -7.1, 0.3), ('b2', 90, 80, -2)`);
    old.prepare('INSERT INTO creatures VALUES (?, ?)').run('b2', saveDesign(strider));
    old.prepare('INSERT INTO creatures VALUES (?, ?)').run('c3', saveDesign(starter));
    old.close();
    const saves = open();
    expect(['a1', 'b2', 'c3', 'd4'].map((player) => saves.growthOf(player))).toEqual([
      ...[1, 1, 1],
      undefined,
    ]);
    expect(saves.placeOf('b2')).toEqual(elsewhere);
    expect(saves.creatureOf('b2')).toEqual(strider);
  });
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

  test('because part of it was wiped', async () => {
    const saves = open();
    for (let i = 0; i < 1000; i++) saves.addPlayer(`player ${i}`);
    opened.pop()?.close();
    const file = join(folder, 'terrain.db');
    const wiped = (await readFile(file)).fill(0, 5 * 4096, 6 * 4096);
    await writeFile(file, wiped);
    expect(() => openSaves(folder, settings)).toThrow(SavesProblem);
    expect(wiped.equals(await readFile(file))).toBe(true);
  });

  test.each([
    ['empty', (file: string) => truncate(file)],
    ['missing', (file: string) => rm(file)],
  ])('because it is %s though there are backups', async (_, lose) => {
    open().backUpIfDue(new Date());
    opened.pop()?.close();
    await lose(join(folder, 'terrain.db'));
    expect(() => openSaves(folder, settings)).toThrow(SavesProblem);
    expect(await backups()).toHaveLength(1);
  });

  test.each(['empty', 'missing'])(
    'because it is %s though the newest progress is still beside it',
    async (lost) => {
      const { saves, one } = openWithPlayers();
      saves.savePlaces(new Map([[one, place]]));
      // What a killed server leaves behind: the newest progress is not in the main file yet.
      const killed = await mkdtemp(join(folder, 'killed-'));
      const progress = join(killed, 'terrain.db-wal');
      await copyFile(join(folder, 'terrain.db-wal'), progress);
      if (lost === 'empty') await writeFile(join(killed, 'terrain.db'), '');
      const { size } = await stat(progress);
      expect(size).toBeGreaterThan(0);
      expect(() => openSaves(killed, settings)).toThrow(SavesProblem);
      expect((await stat(progress)).size).toBe(size);
    },
  );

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
    const { saves, one } = openWithPlayers();
    saves.savePlaces(new Map([[one, place]]));
    saves.backUpIfDue(hours(0));
    saves.savePlaces(new Map([[one, elsewhere]]));
    const [backup] = await backups();
    expect((await restore(backup ?? 'none')).placeOf(one)).toEqual(place);
  });

  test('are made when due, however often the server restarts', async () => {
    open().backUpIfDue(hours(0));
    reopen().backUpIfDue(hours(0.5));
    expect(await backups()).toHaveLength(1);
    reopen().backUpIfDue(hours(1));
    expect(await backups()).toHaveLength(2);
  });

  test('old ones make way, keeping the newest few and one for each recent day', async () => {
    const { saves, one } = openWithPlayers();
    for (let hour = 0; hour < 24 * 10; hour++) {
      saves.savePlaces(new Map([[one, { ...place, x: hour }]]));
      saves.backUpIfDue(hours(hour));
    }
    const kept = await Promise.all(
      (await backups()).map(async (b) => (await restore(b)).placeOf(one)?.x),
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

  test('what failed backups left behind is cleared away by the next one', async () => {
    open().backUpIfDue(hours(0));
    const [backup] = await backups();
    const leftover = join(folder, 'backups', '2029-12-31T00-00-00-000Z.db.part');
    await writeFile(leftover, 'half a backup');
    await writeFile(`${leftover}-journal`, 'half a backup');
    reopen().backUpIfDue(hours(1));
    const now = await backups();
    expect(now).toHaveLength(2);
    expect(now).toContain(backup);
    expect(now.filter((file) => !file.endsWith('.db'))).toEqual([]);
  });

  describe('while the server runs', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: hours(0) });
    });
    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });
    const minutesPass = (count: number) => vi.advanceTimersByTime(count * 60_000);

    test('are made at once and then whenever due', async () => {
      keepBackingUp(open());
      expect(await backups()).toHaveLength(1);
      minutesPass(59);
      expect(await backups()).toHaveLength(1);
      minutesPass(1);
      expect(await backups()).toHaveLength(2);
      minutesPass(60);
      expect(await backups()).toHaveLength(3);
    });

    test('that fail are reported, and tried again a minute later', async () => {
      const complaints: unknown[] = [];
      vi.spyOn(console, 'error').mockImplementation((complaint) => complaints.push(complaint));
      const inTheWay = join(folder, 'backups');
      await writeFile(inTheWay, 'not a folder');
      keepBackingUp(open());
      expect(complaints).toEqual([expect.stringContaining('The backup failed')]);
      await rm(inTheWay);
      minutesPass(1);
      expect(await backups()).toHaveLength(1);
      expect(complaints).toHaveLength(1);
    });
  });
});

describe('players', () => {
  test('are known by nickname, whatever its capitals, and keep a random id for good', () => {
    const fern = open().addPlayer('Fern');
    const saves = reopen();
    expect(saves.playerNamed('fern')).toBe(fern);
    expect(saves.nicknameOf(fern)).toBe('Fern');
    expect(saves.playerNamed('Moss')).toBeUndefined();
    expect(saves.nicknameOf('nobody')).toBeUndefined();
    expect(fern).toMatch(/^[0-9a-f-]{36}$/);
  });

  test.each([
    ['taken', 'FERN'],
    ['empty', '  '],
    ['too long', 'F'.repeat(21)],
    ['not plain text', 'Fe\u0000rn'],
    ['on two lines', 'Fe\nrn'],
  ])('cannot have a nickname that is %s', (_, nickname) => {
    const saves = open();
    saves.addPlayer('Fern');
    expect(() => saves.addPlayer(nickname)).toThrow(SavesProblem);
  });

  test('who do not exist are never saved, and do not stop others from being saved', () => {
    const saves = open();
    const fern = saves.addPlayer('Fern');
    saves.savePlaces(
      new Map([
        ['gone', elsewhere],
        [fern, place],
      ]),
    );
    expect(saves.placeOf('gone')).toBeUndefined();
    expect(saves.placeOf(fern)).toEqual(place);
  });
});
