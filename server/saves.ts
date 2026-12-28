import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Place } from '@terrain/shared/movement/walk.ts';
import { type BackupSettings, Backups } from './backups.ts';

/**
 * The steps that build the save format, oldest first. A saved game remembers how many it has had.
 * Never change or remove one that has reached `main`: add another.
 */
const UPGRADES: readonly string[] = [
  `CREATE TABLE places (
    player TEXT PRIMARY KEY,
    x REAL NOT NULL,
    z REAL NOT NULL,
    heading REAL NOT NULL
  ) STRICT, WITHOUT ROWID`,
];

/** A reason the saved game cannot be used, written for the person running the server. */
export class SavesProblem extends Error {}

/** The saved game: one database file, with its backups in a folder beside it. */
export interface Saves {
  placeOf(player: string): Place | undefined;
  /** Saves all of these or, if anything goes wrong, none. */
  savePlaces(places: ReadonlyMap<string, Place>): void;
  backUpIfDue(now: Date): void;
  close(): void;
}

/** Opens the saved game in this folder, starting a new one if there is none. */
export function openSaves(
  folder: string,
  settings: BackupSettings,
  upgrades: readonly string[] = UPGRADES,
): Saves {
  mkdirSync(folder, { recursive: true });
  const file = join(folder, 'terrain.db');
  const database = new DatabaseSync(file);
  const backups = new Backups(database, join(folder, 'backups'), settings);
  try {
    lock(database);
    checkForDamage(database);
    upgrade(database, upgrades, backups);
  } catch (error) {
    database.close();
    throw explained(error, file);
  }

  return {
    placeOf(player) {
      const row = database.prepare('SELECT x, z, heading FROM places WHERE player = ?').get(player);
      return row && { x: Number(row.x), z: Number(row.z), heading: Number(row.heading) };
    },
    savePlaces(places) {
      // Leaving out places that did not change means an idle game does not wear out the disk.
      const save = database.prepare(
        `INSERT INTO places VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE
         SET x = excluded.x, z = excluded.z, heading = excluded.heading
         WHERE x <> excluded.x OR z <> excluded.z OR heading <> excluded.heading`,
      );
      allOrNothing(database, () => {
        for (const [player, { x, z, heading }] of places) save.run(player, x, z, heading);
      });
    },
    backUpIfDue: (now) => backups.makeIfDue(now),
    close: () => database.close(),
  };
}

/** Keeps the file for this server alone, since two servers would overwrite each other's saves. */
function lock(database: DatabaseSync) {
  database.exec(`
    PRAGMA locking_mode = EXCLUSIVE;
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    BEGIN IMMEDIATE;
    COMMIT;
  `);
}

function checkForDamage(database: DatabaseSync) {
  const found = database.prepare('PRAGMA quick_check').get()?.quick_check;
  if (found !== 'ok') throw new SavesProblem(`it is damaged (${found})`);
}

function upgrade(database: DatabaseSync, upgrades: readonly string[], backups: Backups) {
  const had = Number(database.prepare('PRAGMA user_version').get()?.user_version);
  if (had === upgrades.length) return;
  if (had > upgrades.length) throw new SavesProblem('a newer version of the game made it');
  if (had > 0) backups.make(`before-upgrade-${had}-to-${upgrades.length}`);
  allOrNothing(database, () => {
    for (const step of upgrades.slice(had)) database.exec(step);
    database.exec(`PRAGMA user_version = ${upgrades.length}`);
  });
}

function allOrNothing(database: DatabaseSync, change: () => void) {
  database.exec('BEGIN IMMEDIATE');
  try {
    change();
    database.exec('COMMIT');
  } catch (error) {
    // Some failures, such as a full disk, have already undone everything.
    if (database.isTransaction) database.exec('ROLLBACK');
    throw error;
  }
}

/** SQLite's codes for the problems a person can do something about. */
const REASONS = new Map([
  [5, 'another server is using it'],
  [11, 'it is damaged'],
  [26, 'it is damaged'],
]);

function explained(error: unknown, file: string): unknown {
  const reason =
    error instanceof SavesProblem
      ? error.message
      : REASONS.get((error as { errcode?: number }).errcode ?? 0);
  return reason
    ? new SavesProblem(`The saved game ${file} cannot be used: ${reason}.`, { cause: error })
    : error;
}
