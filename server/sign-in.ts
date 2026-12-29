import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { newComplaints } from './complaints.ts';
import { allOrNothing, openDatabase, SavesProblem } from './database.ts';
import { wipeTraces } from './erase.ts';
import type { Saves } from './saves.ts';

/** Never change or remove a step that has reached `main`: add another. */
const UPGRADES: readonly string[] = [
  `CREATE TABLE links (
    hash TEXT PRIMARY KEY,
    player TEXT NOT NULL,
    label TEXT NOT NULL,
    ends INTEGER NOT NULL
  ) STRICT, WITHOUT ROWID;
  CREATE TABLE devices (
    id TEXT PRIMARY KEY,
    hash TEXT NOT NULL UNIQUE,
    player TEXT NOT NULL,
    label TEXT NOT NULL,
    over_https INTEGER NOT NULL,
    added INTEGER NOT NULL,
    last_used INTEGER NOT NULL
  ) STRICT, WITHOUT ROWID;
  CREATE TABLE refused_players (
    player TEXT PRIMARY KEY,
    for_good INTEGER NOT NULL
  ) STRICT, WITHOUT ROWID`,
  'ALTER TABLE devices ADD COLUMN seen INTEGER NOT NULL DEFAULT 0',
];

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const LINK_LASTS = 10 * MINUTE;
/** A device that nobody uses for this long is signed out. Browsers are told to forget it then too. */
export const DEVICE_LASTS = 90 * DAY;

export interface Device {
  id: string;
  player: string;
}

export interface ListedDevice extends Device {
  /** What the administrator called it. */
  label: string;
  added: Date;
  lastUsed: Date;
  /** Whether the administrator has yet to say that they know this device. */
  isNew: boolean;
}

/** Who may play, and on which devices. Links and devices are known only by a hash, so its file lets nobody in. */
export interface SignIn {
  /** Makes a link for one device of this player, and returns its secret. */
  makeLink(player: string, label: string, now: Date): string;
  /**
   * Signs a device in with a link, which then stops working. If this cannot be stored it throws, and the link still works. The device gives up any sign-in it had. Returns the
   * device's own secret, or undefined if the link is no good.
   */
  useLink(
    link: string,
    overHttps: boolean,
    now: Date,
    before?: string,
  ): { secret: string; player: string } | undefined;
  /** The device with this secret, if it may play now. */
  deviceWith(secret: string, overHttps: boolean, now: Date): Device | undefined;
  /** Whether a device that was let in before may stay. */
  mayStay(device: Device): boolean;
  /** Whether this player still exists, paused or not. */
  isKnown(player: string): boolean;
  devices(): ListedDevice[];
  /** The administrator knows this device. */
  markSeen(device: string): void;
  remove(device: string): void;
  /** Refuses a player everywhere until resumed. */
  pause(player: string): void;
  resume(player: string): void;
  isPaused(player: string): boolean;
  /** Refuses a player everywhere for good, and forgets their devices. */
  shutOut(player: string): void;
  /** Everyone who was ever shut out. */
  deletedPlayers(): string[];
  /** Rewrites the file, so that nothing removed from it, such as a device's label, can still be read there. */
  wipeTraces(): void;
  /** Calls this after anyone who could play before no longer can. */
  onRefused(listener: () => void): void;
  close(): void;
}

/** Opens the sign-in file. It is kept out of the backups, so that going back to one lets nobody back in. */
export function openSignIn(folder: string, saves: Pick<Saves, 'nicknameOf'>): SignIn {
  const database = openDatabase(join(folder, 'sign-in.db'), {
    name: 'sign-in file',
    ifDamaged:
      'Move it out of the way, and make a new link for each device. No progress is lost, but pauses are forgotten.',
    upgrades: UPGRADES,
  });
  // A Mac may otherwise say that something is on the disk when it is not yet.
  database.exec('PRAGMA fullfsync = ON');

  const complain = newComplaints('Could not note that a device was used. Its player goes on:');
  const listeners: (() => void)[] = [];
  const nowRefused = () => {
    for (const listener of listeners) listener();
  };
  const cancelLinks = (player: string) =>
    database.prepare('DELETE FROM links WHERE player = ?').run(player);
  /** The player must exist in the saved game, which may be an older one, and not be refused. */
  const mayPlay = (player: string) =>
    saves.nicknameOf(player) !== undefined &&
    !database.prepare('SELECT 1 FROM refused_players WHERE player = ?').get(player);

  return {
    makeLink(player, label, now) {
      if (!mayPlay(player)) throw new SavesProblem('This player is paused or does not exist.');
      const link = newSecret();
      allOrNothing(database, () => {
        database.prepare('DELETE FROM links WHERE ends < ?').run(now.getTime());
        database
          .prepare('INSERT INTO links VALUES (?, ?, ?, ?)')
          .run(hash(link), player, label, now.getTime() + LINK_LASTS);
      });
      return link;
    },
    useLink(link, overHttps, now, before) {
      const device = allOrNothing(database, () => {
        const found = database
          .prepare('DELETE FROM links WHERE hash = ? RETURNING player, label, ends')
          .get(hash(link));
        if (!found || Number(found.ends) < now.getTime() || !mayPlay(String(found.player)))
          return undefined;
        if (before) database.prepare('DELETE FROM devices WHERE hash = ?').run(hash(before));
        const secret = newSecret();
        const [player, at] = [String(found.player), now.getTime()];
        database
          .prepare('INSERT INTO devices VALUES (?, ?, ?, ?, ?, ?, ?, 0)')
          .run(randomUUID(), hash(secret), player, String(found.label), Number(overHttps), at, at);
        return { secret, player };
      });
      if (device && before) nowRefused();
      return device;
    },
    deviceWith(secret, overHttps, now) {
      const at = now.getTime();
      const found = database
        .prepare(
          `SELECT id, player, last_used FROM devices
           WHERE hash = ? AND over_https = ? AND last_used >= ?`,
        )
        .get(hash(secret), Number(overHttps), at - DEVICE_LASTS);
      if (!found || !mayPlay(String(found.player))) return undefined;
      const device = { id: String(found.id), player: String(found.player) };
      if (at - Number(found.last_used) >= DAY) {
        try {
          database.prepare('UPDATE devices SET last_used = ? WHERE id = ?').run(at, device.id);
        } catch (error) {
          complain(error);
        }
      }
      return device;
    },
    mayStay({ id, player }) {
      return (
        mayPlay(player) &&
        database.prepare('SELECT 1 FROM devices WHERE id = ?').get(id) !== undefined
      );
    },
    isKnown: (player) =>
      saves.nicknameOf(player) !== undefined &&
      !database.prepare('SELECT 1 FROM refused_players WHERE player = ? AND for_good').get(player),
    devices: () =>
      database
        .prepare('SELECT * FROM devices ORDER BY added')
        .all()
        .map((row) => ({
          id: String(row.id),
          player: String(row.player),
          label: String(row.label),
          added: new Date(Number(row.added)),
          lastUsed: new Date(Number(row.last_used)),
          isNew: row.seen === 0,
        })),
    markSeen(device) {
      database.prepare('UPDATE devices SET seen = 1 WHERE id = ?').run(device);
    },
    remove(device) {
      database.prepare('DELETE FROM devices WHERE id = ?').run(device);
      nowRefused();
    },
    pause(player) {
      allOrNothing(database, () => {
        cancelLinks(player);
        database
          .prepare('INSERT INTO refused_players VALUES (?, 0) ON CONFLICT DO NOTHING')
          .run(player);
      });
      nowRefused();
    },
    resume(player) {
      database.prepare('DELETE FROM refused_players WHERE player = ? AND NOT for_good').run(player);
    },
    isPaused: (player) =>
      database.prepare('SELECT 1 FROM refused_players WHERE player = ?').get(player) !== undefined,
    shutOut(player) {
      allOrNothing(database, () => {
        cancelLinks(player);
        database.prepare('DELETE FROM devices WHERE player = ?').run(player);
        database
          .prepare(
            'INSERT INTO refused_players VALUES (?, 1) ON CONFLICT DO UPDATE SET for_good = 1',
          )
          .run(player);
      });
      nowRefused();
    },
    deletedPlayers: () =>
      database
        .prepare('SELECT player FROM refused_players WHERE for_good')
        .all()
        .map((row) => String(row.player)),
    wipeTraces: () => wipeTraces(database),
    onRefused: (listener) => listeners.push(listener),
    close: () => database.close(),
  };
}

/** Too long to guess, and safe to put in a link. */
const newSecret = () => randomBytes(32).toString('base64url');
const hash = (secret: string) => createHash('sha256').update(secret).digest('base64url');
