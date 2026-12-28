import { spawn } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { copyFile, cp, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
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

    expect(deletePlayer({ saves, signIn }, fern)).toEqual({ uncleaned: [] });

    expect(await filesNaming('Fernanda')).toEqual([]);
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
    expect(deletePlayer({ saves, signIn }, fern)).toEqual({ uncleaned: [first] });
    expect(await filesNaming('Fernanda')).toEqual([first]);
    expect((await inBackup(second)).fern).toBeUndefined();
  });
});

describe('when the server starts', () => {
  test('a deletion that had only just begun is finished', async () => {
    saves.backUpIfDue(hours(0));
    signIn.shutOut(fern);
    close();
    open();
    expect(finishDeletions({ saves, signIn })).toEqual({ uncleaned: [] });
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

test('killed at any moment, a deletion has either not begun or is finished at the next start', async () => {
  for (let hour = 0; hour < 10; hour++) saves.backUpIfDue(hours(hour));
  close();
  const runner = fileURLToPath(new URL('testing/delete-player.ts', import.meta.url));
  /** Kills the deletion once it has replaced this many backups, or lets it finish. */
  const deleteIn = async (copy: string, killAfter: number) => {
    const inside = join(copy, 'backups');
    const before = new Set(readdirSync(inside).map((file) => statSync(join(inside, file)).ino));
    const replaced = () =>
      readdirSync(inside).filter(
        (file) =>
          file.endsWith('.db') &&
          !before.has(statSync(join(inside, file), { throwIfNoEntry: false })?.ino ?? 0),
      ).length;
    const child = spawn(process.execPath, [runner, copy, fern]);
    await new Promise((began) => child.stdout.once('data', began));
    const watching = setInterval(() => {
      if (replaced() >= killAfter) child.kill('SIGKILL');
    }, 1);
    await new Promise((ended) => child.on('close', ended));
    clearInterval(watching);
  };
  const copyOf = async () => {
    const copy = await mkdtemp(join(tmpdir(), 'terrain-'));
    await cp(folder, copy, { recursive: true });
    return copy;
  };

  const whole = await copyOf();
  await deleteIn(whole, Number.POSITIVE_INFINITY);
  expect(await filesNaming('Fernanda', whole)).toEqual([]);
  await rm(whole, { recursive: true });

  const unfinished: string[][] = [];
  for (let kill = 0; kill < 9; kill++) {
    const copy = await copyOf();
    await deleteIn(copy, kill);
    unfinished.push(await filesNaming('Fernanda', copy));
    open(copy);
    finishDeletions({ saves, signIn });
    const began = saves.nicknameOf(fern) === undefined;
    if (began) expect(await filesNaming('Fernanda', copy)).toEqual([]);
    else expect(saves.placeOf(fern)).toEqual(place);
    expect(saves.placeOf(moss)).toEqual(elsewhere);
    close();
    expect(await backups(copy)).toHaveLength(10);
    for (const file of await backups(copy))
      expect((await inBackup(file, copy)).moss).toEqual(elsewhere);
    await rm(copy, { recursive: true });
  }
  // Some of them really were cut short.
  expect(unfinished.filter((files) => files.length > 0).length).toBeGreaterThan(3);
  open();
}, 60_000);
