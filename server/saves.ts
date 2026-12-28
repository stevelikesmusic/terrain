import { mkdirSync, readdirSync, statSync } from 'node:fs';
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
  checkForLoss(folder, file);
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

/** SQLite would take a missing or empty file for a new game, and everyone would start again from nothing. */
function checkForLoss(folder: string, file: string) {
  if (sizeOf(file) > 0) return;
  const found = [];
  if (hasBackups(join(folder, 'backups'))) found.push('there are backups');
  if (sizeOf(`${file}-wal`) > 0) found.push('terrain.db-wal still holds progress');
  if (found.length === 0) return;
  throw new SavesProblem(
    `The saved game ${file} cannot be used: it is missing or empty, but ${found.join(' and ')}. ${GO_BACK}
To start a new game instead, move the whole folder ${folder} away.`,
  );
}

const sizeOf = (file: string) => statSync(file, { throwIfNoEntry: false })?.size ?? 0;

function hasBackups(folder: string) {
  const exists = statSync(folder, { throwIfNoEntry: false })?.isDirectory();
  return exists && readdirSync(folder).some((name) => name.endsWith('.db'));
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
  if (found !== 'ok') throw new SavesProblem(`it is damaged (${found}). ${GO_BACK}`);
}

function upgrade(database: DatabaseSync, upgrades: readonly string[], backups: Backups) {
  const had = Number(database.prepare('PRAGMA user_version').get()?.user_version);
  if (had === upgrades.length) return;
  if (had > upgrades.length) throw new SavesProblem('a newer version of the game made it.');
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

const GO_BACK = 'The README says how to go back to a backup.';

/** SQLite's codes for the problems a person can do something about. */
const REASONS = new Map([
  [5, 'another server is using it.'],
  [11, `it is damaged. ${GO_BACK}`],
  [26, `it is damaged. ${GO_BACK}`],
]);

function explained(error: unknown, file: string): unknown {
  const reason =
    error instanceof SavesProblem
      ? error.message
      : REASONS.get((error as { errcode?: number }).errcode ?? 0);
  return reason
    ? new SavesProblem(`The saved game ${file} cannot be used: ${reason}`, { cause: error })
    : error;
}
