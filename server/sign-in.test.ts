import { copyFile, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { openSaves, type Saves } from './saves.ts';
import { openSignIn, type SignIn } from './sign-in.ts';

const settings = { backUpEveryMinutes: 60, latestBackupsToKeep: 3, daysOfBackupsToKeep: 5 };
const start = Date.UTC(2030, 0, 1);
const minutes = (count: number) => new Date(start + count * 60_000);
const days = (count: number) => minutes(count * 24 * 60);
const now = minutes(0);

let folder: string;
let saves: Saves;
let signIn: SignIn;
let fern: string;
let moss: string;

function open() {
  saves = openSaves(folder, settings);
  signIn = openSignIn(folder, saves);
}
function close() {
  signIn.close();
  saves.close();
}
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'terrain-'));
  open();
  fern = saves.addPlayer('Fern');
  moss = saves.addPlayer('Moss');
});
afterEach(async () => {
  close();
  await rm(folder, { recursive: true });
});

/** Signs a device in over https, and returns its secret. */
function newDevice(player: string, at = now) {
  const device = signIn.useLink(signIn.makeLink(player, 'tablet', at), true, at);
  if (!device) throw new Error('The link did not work');
  return device.secret;
}

function change(sql: string) {
  close();
  const file = new DatabaseSync(join(folder, 'sign-in.db'));
  file.exec(sql);
  file.close();
  open();
}
/** Makes these writes to the sign-in file fail in the way that they do on a full disk. */
const fillDisk = (writes: string) =>
  change(`CREATE TRIGGER full BEFORE ${writes}
    BEGIN SELECT RAISE(ABORT, 'database or disk is full'); END`);
const freeDisk = () => change('DROP TRIGGER full');

const playerWith = (secret: string, at = now) => signIn.deviceWith(secret, true, at)?.player;

describe('a link', () => {
  test('signs in one device, as the player it was made for', () => {
    const link = signIn.makeLink(fern, 'tablet', now);
    const device = signIn.useLink(link, true, now);
    expect(device?.player).toBe(fern);
    expect(playerWith(device?.secret ?? '')).toBe(fern);
  });

  test('works only once', () => {
    const link = signIn.makeLink(fern, 'tablet', now);
    expect(signIn.useLink(link, true, now)).toBeDefined();
    expect(signIn.useLink(link, true, now)).toBeUndefined();
    expect(signIn.devices()).toHaveLength(1);
  });

  test('works for 10 minutes and no longer', () => {
    const [first, second] = [
      signIn.makeLink(fern, 'tablet', now),
      signIn.makeLink(fern, 'tablet', now),
    ];
    expect(signIn.useLink(first, true, minutes(9.9))).toBeDefined();
    expect(signIn.useLink(second, true, minutes(10.1))).toBeUndefined();
  });

  test('is still good after the server restarts', () => {
    const link = signIn.makeLink(fern, 'tablet', now);
    close();
    open();
    expect(signIn.useLink(link, true, now)?.player).toBe(fern);
  });

  test('is not a device, and a device is not a link', () => {
    const link = signIn.makeLink(fern, 'tablet', now);
    expect(playerWith(link)).toBeUndefined();
    expect(signIn.useLink(newDevice(fern), true, now)).toBeUndefined();
  });

  test('cannot be made for someone who is not a player', () => {
    expect(() => signIn.makeLink('nobody', 'tablet', now)).toThrow();
  });
});

describe('a device', () => {
  test('stays signed in after the server restarts', () => {
    const secret = newDevice(fern);
    close();
    open();
    expect(playerWith(secret)).toBe(fern);
  });

  test('that nobody used for 90 days is signed out, however long it was used before', () => {
    const secret = newDevice(fern);
    expect(playerWith(secret, days(80))).toBe(fern);
    expect(playerWith(secret, days(160))).toBe(fern);
    expect(playerWith(secret, days(251))).toBeUndefined();
  });

  test('that signed in over http is refused over https, where its cookie may be a copy', () => {
    const overHttp = signIn.useLink(signIn.makeLink(fern, 'tablet', now), false, now);
    expect(signIn.deviceWith(overHttp?.secret ?? '', false, now)?.player).toBe(fern);
    expect(playerWith(overHttp?.secret ?? '')).toBeUndefined();
  });

  test('that is removed is refused, and others stay signed in', () => {
    const [lost, kept] = [newDevice(fern), newDevice(fern)];
    signIn.remove(signIn.deviceWith(lost, true, now)?.id ?? '');
    expect(playerWith(lost)).toBeUndefined();
    expect(playerWith(kept)).toBe(fern);
  });

  test('that uses a new link gives up its old sign-in', () => {
    const old = newDevice(fern);
    const next = signIn.useLink(signIn.makeLink(moss, 'tablet', now), true, now, old);
    expect(playerWith(next?.secret ?? '')).toBe(moss);
    expect(playerWith(old)).toBeUndefined();
    expect(signIn.devices()).toHaveLength(1);
  });

  test('that tries a bad link keeps its sign-in', () => {
    const old = newDevice(fern);
    expect(signIn.useLink('made up', true, now, old)).toBeUndefined();
    expect(playerWith(old)).toBe(fern);
  });

  test('is listed with its player, its label and when it was added and last used', () => {
    const secret = newDevice(fern);
    signIn.deviceWith(secret, true, days(3));
    expect(signIn.devices()).toEqual([
      {
        id: expect.any(String),
        player: fern,
        label: 'tablet',
        added: now,
        lastUsed: days(3),
        isNew: true,
      },
    ]);
  });

  test('that cannot be stored is not signed in, and its link can be used later', () => {
    const link = signIn.makeLink(fern, 'tablet', now);
    fillDisk('INSERT ON devices');
    expect(() => signIn.useLink(link, true, now)).toThrow('full');
    freeDisk();
    expect(signIn.useLink(link, true, now)?.player).toBe(fern);
  });

  test('still lets its player in when the disk is too full to note that it was used', () => {
    const secret = newDevice(fern);
    fillDisk('UPDATE ON devices');
    const complaints = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const day of [3, 4, 5]) expect(playerWith(secret, days(day))).toBe(fern);
    // Once is enough: it would otherwise fill the disk with complaints about the full disk.
    expect(complaints.mock.calls).toEqual([[expect.any(String), expect.any(Error)]]);
    complaints.mockRestore();
  });

  test.each(['', 'made up', '%', "' OR 1=1 --", 'x'.repeat(5000)])('is not "%s"', (secret) => {
    newDevice(fern);
    expect(playerWith(secret)).toBeUndefined();
  });
});

describe('a paused player', () => {
  test('is refused on every device until resumed, and unused links are cancelled', () => {
    const [one, two] = [newDevice(fern), newDevice(fern)];
    const other = newDevice(moss);
    const link = signIn.makeLink(fern, 'phone', now);
    signIn.pause(fern);
    expect([playerWith(one), playerWith(two)]).toEqual([undefined, undefined]);
    expect(playerWith(other)).toBe(moss);
    expect(() => signIn.makeLink(fern, 'phone', now)).toThrow();
    signIn.resume(fern);
    expect([playerWith(one), playerWith(two)]).toEqual([fern, fern]);
    expect(signIn.useLink(link, true, now)).toBeUndefined();
  });
});

describe('a deleted player', () => {
  test('is refused for good, with every device and link', () => {
    const secret = newDevice(fern);
    const link = signIn.makeLink(fern, 'phone', now);
    signIn.shutOut(fern);
    signIn.resume(fern);
    expect(playerWith(secret)).toBeUndefined();
    expect(signIn.useLink(link, true, now)).toBeUndefined();
    expect(() => signIn.makeLink(fern, 'phone', now)).toThrow();
    expect(signIn.devices()).toEqual([]);
  });
});

test('going back to an older backup lets nobody back in', async () => {
  const [removed, paused, deleted, kept] = [
    newDevice(fern),
    newDevice(moss),
    newDevice(saves.addPlayer('Reed')),
    newDevice(fern),
  ];
  const reed = playerWith(deleted) ?? '';
  saves.backUpIfDue(now);
  const late = newDevice(saves.addPlayer('Late'));
  signIn.remove(signIn.deviceWith(removed, true, now)?.id ?? '');
  signIn.pause(moss);
  signIn.shutOut(reed);

  close();
  await rm(join(folder, 'terrain.db'));
  const [backup = ''] = await readdir(join(folder, 'backups'));
  await copyFile(join(folder, 'backups', backup), join(folder, 'terrain.db'));
  open();

  expect([removed, paused, deleted].map((secret) => playerWith(secret))).toEqual([
    undefined,
    undefined,
    undefined,
  ]);
  // This one is not a player in the older game.
  expect(playerWith(late)).toBeUndefined();
  expect(playerWith(kept)).toBe(fern);
});

test('whoever listens hears of each player or device that is refused from now on', () => {
  let heard = 0;
  signIn.onRefused(() => heard++);
  const removed = newDevice(fern);
  signIn.remove(signIn.deviceWith(removed, true, now)?.id ?? '');
  expect(heard).toBe(1);
  signIn.pause(fern);
  expect(heard).toBe(2);
  signIn.shutOut(moss);
  expect(heard).toBe(3);
  signIn.useLink(signIn.makeLink(saves.addPlayer('Reed'), 'tablet', now), true, now, 'old');
  expect(heard).toBe(4);
});

test('a copy of the files is no use for signing in', async () => {
  const link = signIn.makeLink(fern, 'tablet', now);
  const secret = newDevice(moss);
  const files = await Promise.all(
    (await readdir(folder)).map((file) => readFile(join(folder, file), 'latin1')),
  );
  expect(files.join('')).toContain('Fern');
  expect(files.join('')).not.toContain(link);
  expect(files.join('')).not.toContain(secret);
});
