import { spawn } from 'node:child_process';
import { copyFile, cp, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { starter } from '@terrain/shared/design/starter.ts';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { deletePlayer, finishDeletions } from './deletion.ts';
import { openSaves, type Saves } from './saves.ts';
import { openSignIn, type SignIn } from './sign-in.ts';

const settings = { backUpEveryMinutes: 60, latestBackupsToKeep: 100, daysOfBackupsToKeep: 1 };
const start = Date.UTC(2030, 0, 1);
const now = new Date(start);
const hours = (count: number) => new Date(start + count * 3_600_000);
const place = { x: 1.25, z: -7.1, heading: 0.3 };
const elsewhere = { x: 90, z: 80, heading: -2 };

let folder: string;
let saves: Saves;
let signIn: SignIn;
let fern: string;
let moss: string;

function open(from = folder) {
  saves = openSaves(from, settings);
  signIn = openSignIn(from, saves);
}
function close() {
  signIn.close();
  saves.close();
}
function newDevice(player: string, label: string) {
  return signIn.useLink(signIn.makeLink(player, label, now), true, now)?.secret ?? '';
}

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'terrain-'));
  open();
  fern = saves.addPlayer('Fernanda');
  moss = saves.addPlayer('Moss');
  newDevice(fern, "Fernanda's tablet");
  saves.savePlaces(
    new Map([
      [fern, place],
      [moss, elsewhere],
    ]),
  );
});
afterEach(async () => {
  close();
  await rm(folder, { recursive: true });
});

/** The files, in any folder in here, with this name anywhere in their bytes. */
async function filesNaming(name: string, inside = folder) {
  const found: string[] = [];
  for (const entry of await readdir(inside, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const bytes = await readFile(join(entry.parentPath, entry.name));
    if (bytes.toString('latin1').toLowerCase().includes(name.toLowerCase())) found.push(entry.name);
  }
  return found;
}
const backups = async (inside = folder) =>
  (await readdir(join(inside, 'backups'))).filter((file) => file.endsWith('.db'));

/** What a backup holds, when someone goes back to it in a new folder without the sign-in file. */
async function inBackup(file: string, inside = folder) {
  const restored = await mkdtemp(join(tmpdir(), 'terrain-'));
  await copyFile(join(inside, 'backups', file), join(restored, 'terrain.db'));
  const old = openSaves(restored, settings);
  const found = { fern: old.placeOf(fern), moss: old.placeOf(moss), name: old.nicknameOf(moss) };
  old.close();
  await rm(restored, { recursive: true });
  return found;
}

describe('deleting a player', () => {
  test('leaves their nickname nowhere, and everyone else as they were', async () => {
    saves.backUpIfDue(hours(0));
    saves.savePlaces(new Map([[fern, elsewhere]]));
    saves.backUpIfDue(hours(1));
    // Made while the clock was wrong, and before an upgrade.
    saves.backUpIfDue(hours(100_000));
    const [first = ''] = await backups();
    const kept = join(folder, 'backups');
    await copyFile(join(kept, first), join(kept, 'before-upgrade-2-to-3.db'));
    await copyFile(join(kept, first), join(kept, '2029-01-01T00-00-00-000Z.db.part'));
    expect(await filesNaming('Fernanda')).toEqual(
      expect.arrayContaining(['sign-in.db-wal', 'before-upgrade-2-to-3.db']),
    );

    expect(deletePlayer({ saves, signIn }, fern)).toEqual({ damaged: [], unfinished: [] });

    expect(await filesNaming('Fernanda')).toEqual([]);
    // Only the list of who may never come back still knows their id.
    expect(await filesNaming(fern)).toEqual(['sign-in.db']);
    expect(saves.placeOf(fern)).toBeUndefined();
    expect(saves.placeOf(moss)).toEqual(elsewhere);
    const left = await backups();
    expect(left).toHaveLength(4);
    for (const file of left)
      expect(await inBackup(file), file).toEqual({
        fern: undefined,
        moss: elsewhere,
        name: 'Moss',
      });
  });

  test('leaves their creature nowhere either, and everyone else keeps theirs', async () => {
    const painted = (base: string) => ({ ...starter, color: { ...starter.color, base } });
    saves.saveCreature(fern, painted('#123abc'));
    saves.saveCreature(moss, painted('#456def'));
    saves.backUpIfDue(hours(0));
    expect(await filesNaming('#123abc')).not.toEqual([]);
    deletePlayer({ saves, signIn }, fern);
    expect(await filesNaming('#123abc')).toEqual([]);
    expect(saves.creatureOf(moss)).toEqual(painted('#456def'));
    expect(await filesNaming('#456def')).toEqual(expect.arrayContaining(await backups()));
  });

  test('frees the nickname, but whoever has it next is someone else', () => {
    const secret = newDevice(fern, 'phone');
    deletePlayer({ saves, signIn }, fern);
    const next = saves.addPlayer('Fernanda');
    expect(next).not.toBe(fern);
    expect(saves.placeOf(next)).toBeUndefined();
    expect(signIn.deviceWith(secret, true, now)).toBeUndefined();
  });

  test('names a backup that cannot be read, cleans the others and leaves that one alone', async () => {
    saves.backUpIfDue(hours(0));
    saves.backUpIfDue(hours(1));
    const [first = '', second = ''] = await backups();
    const damaged = `${(await readFile(join(folder, 'backups', first))).toString('latin1')}`;
    await writeFile(join(folder, 'backups', first), `not a database ${damaged}`, 'latin1');
    expect(deletePlayer({ saves, signIn }, fern)).toEqual({ damaged: [first], unfinished: [] });
    expect(await filesNaming('Fernanda')).toEqual([first]);
    expect((await inBackup(second)).fern).toBeUndefined();
  });

  test('names a damaged backup that still opens', async () => {
    saves.backUpIfDue(hours(0));
    const [backup = ''] = await backups();
    const file = join(folder, 'backups', backup);
    const bytes = await readFile(file);
    // The count of unused pages, which is wrong now.
    bytes.writeUInt32BE(1, 36);
    await writeFile(file, bytes);
    expect(deletePlayer({ saves, signIn }, fern)).toEqual({ damaged: [backup], unfinished: [] });
  });

  test('a healthy backup that a full disk keeps from being cleaned is not called damaged', async () => {
    saves.backUpIfDue(hours(0));
    saves.backUpIfDue(hours(1));
    const [first = ''] = await backups();
    const change = (sql: string) => {
      const file = new DatabaseSync(join(folder, 'backups', first));
      file.exec(sql);
      file.close();
    };
    change(`CREATE TRIGGER full BEFORE DELETE ON players
      BEGIN SELECT RAISE(ABORT, 'database or disk is full'); END`);
    expect(deletePlayer({ saves, signIn }, fern)).toEqual({ damaged: [], unfinished: [first] });
    // Half a cleaned copy would keep the disk full.
    expect(await readdir(join(folder, 'backups'))).toHaveLength(2);
    expect((await inBackup(first)).moss).toEqual(elsewhere);

    change('DROP TRIGGER full');
    expect(finishDeletions({ saves, signIn })).toEqual({ damaged: [], unfinished: [] });
    expect(await filesNaming('Fernanda')).toEqual([]);
  });

  test('erases a paused player too', async () => {
    signIn.pause(fern);
    deletePlayer({ saves, signIn }, fern);
    expect(await filesNaming('Fernanda')).toEqual([]);
    signIn.resume(fern);
    expect(signIn.isKnown(fern)).toBe(false);
  });
});

/** Tables of the saved game that hold nothing about any player. Think twice before adding one here. */
// `picked` is the fruit that is gone in the valley, by plant and fruit: it doesn't say who picked it.
// `browsed` is the same for grass and leaves.
const ABOUT_NOBODY: string[] = ['browsed', 'picked'];

test('deleting reaches every table: each one names its player in a column called `player`', () => {
  close();
  const file = new DatabaseSync(join(folder, 'terrain.db'));
  const columns = file
    .prepare(
      `SELECT tables.name AS "table", columns.name AS "column"
       FROM sqlite_master AS tables, pragma_table_info(tables.name) AS columns
       WHERE tables.type = 'table'`,
    )
    .all();
  file.close();
  open();
  const missed = new Set(columns.map(({ table }) => String(table)));
  // The list of players itself is where the ids come from.
  for (const table of ['players', ...ABOUT_NOBODY]) missed.delete(table);
  for (const { table, column } of columns) if (column === 'player') missed.delete(String(table));
  expect([...missed]).toEqual([]);
  expect(columns).toContainEqual({ table: 'places', column: 'player' });
});

describe('when the server starts', () => {
  test('a deletion that had only just begun is finished', async () => {
    saves.backUpIfDue(hours(0));
    signIn.shutOut(fern);
    close();
    open();
    expect(finishDeletions({ saves, signIn })).toEqual({ damaged: [], unfinished: [] });
    expect(await filesNaming('Fernanda')).toEqual([]);
    expect(saves.nicknameOf(moss)).toBe('Moss');
  });

  test('someone who came back with an older save or backup is deleted again', async () => {
    saves.backUpIfDue(hours(0));
    const [backup = ''] = await backups();
    const aside = join(folder, 'aside');
    await copyFile(join(folder, 'backups', backup), aside);
    deletePlayer({ saves, signIn }, fern);
    close();
    await rm(join(folder, 'terrain.db'));
    await copyFile(aside, join(folder, 'terrain.db'));
    await copyFile(aside, join(folder, 'backups', 'put-back.db'));
    await rm(aside);
    open();
    expect(saves.nicknameOf(fern)).toBe('Fernanda');
    finishDeletions({ saves, signIn });
    expect(await filesNaming('Fernanda')).toEqual([]);
  });

  test('a paused player is not touched', () => {
    signIn.pause(fern);
    finishDeletions({ saves, signIn });
    expect(saves.nicknameOf(fern)).toBe('Fernanda');
    expect(saves.placeOf(fern)).toEqual(place);
  });
});

test('killed before any step, a deletion has either not begun or is finished at the next start', async () => {
  for (let hour = 0; hour < 4; hour++) saves.backUpIfDue(hours(hour));
  close();
  const runner = fileURLToPath(new URL('testing/delete-player.ts', import.meta.url));
  /** Deletes the player in a copy of the folder, killed before this step. */
  const deleteUntil = async (step: number) => {
    const copy = await mkdtemp(join(tmpdir(), 'terrain-'));
    await cp(folder, copy, { recursive: true });
    const child = spawn(process.execPath, [runner, copy, fern, String(step)]);
    let said = '';
    child.stdout.on('data', (chunk) => {
      said += chunk;
    });
    const signal = await new Promise((ended) => child.on('close', (_, by) => ended(by)));
    return { copy, said, signal };
  };

  const whole = await deleteUntil(0);
  expect(await filesNaming('Fernanda', whole.copy)).toEqual([]);
  await rm(whole.copy, { recursive: true });
  const steps = Number(whole.said);
  expect(steps).toBeGreaterThan(20);

  let cutShort = 0;
  for (let from = 1; from <= steps; from += 6) {
    const some = Array.from({ length: Math.min(6, steps - from + 1) }, (_, i) => from + i);
    for (const { copy, signal } of await Promise.all(some.map(deleteUntil))) {
      expect(signal).toBe('SIGKILL');
      if ((await filesNaming('Fernanda', copy)).length > 0) cutShort++;
      open(copy);
      finishDeletions({ saves, signIn });
      const began = saves.nicknameOf(fern) === undefined;
      if (began) expect(await filesNaming('Fernanda', copy)).toEqual([]);
      else expect(saves.placeOf(fern)).toEqual(place);
      expect(saves.placeOf(moss)).toEqual(elsewhere);
      close();
      const left = await backups(copy);
      expect(left).toHaveLength(4);
      for (const file of left) expect((await inBackup(file, copy)).moss).toEqual(elsewhere);
      await rm(copy, { recursive: true });
    }
  }
  expect(cutShort).toBeGreaterThan(steps / 2);
  open();
}, 60_000);
