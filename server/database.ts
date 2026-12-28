import { DatabaseSync } from 'node:sqlite';

/** A reason a file of ours cannot be used, written for the person running the server. */
export class SavesProblem extends Error {}

interface DatabaseOptions {
  /** What the file is, such as "saved game". */
  name: string;
  /** What someone can do when the file is damaged. */
  ifDamaged: string;
  /** The steps that build the format, oldest first. The file remembers how many it has had. */
  upgrades: readonly string[];
  beforeUpgrade?: (database: DatabaseSync, had: number) => void;
}

/** Opens a database for this server alone, checks it for damage and brings its format up to date. */
export function openDatabase(file: string, options: DatabaseOptions): DatabaseSync {
  const database = new DatabaseSync(file);
  try {
    lock(database);
    checkForDamage(database);
    upgrade(database, options);
  } catch (error) {
    database.close();
    throw explained(error, file, options);
  }
  return database;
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

class Damaged extends Error {}

export function checkForDamage(database: DatabaseSync) {
  const found = database.prepare('PRAGMA quick_check').get()?.quick_check;
  if (found !== 'ok') throw new Damaged(String(found));
}

function upgrade(database: DatabaseSync, { upgrades, beforeUpgrade }: DatabaseOptions) {
  const had = Number(database.prepare('PRAGMA user_version').get()?.user_version);
  if (had === upgrades.length) return;
  if (had > upgrades.length) throw new SavesProblem('a newer version of the game made it.');
  if (had > 0) beforeUpgrade?.(database, had);
  allOrNothing(database, () => {
    for (const step of upgrades.slice(had)) database.exec(step);
    database.exec(`PRAGMA user_version = ${upgrades.length}`);
  });
}

export function allOrNothing<T>(database: DatabaseSync, change: () => T): T {
  database.exec('BEGIN IMMEDIATE');
  try {
    const result = change();
    database.exec('COMMIT');
    return result;
  } catch (error) {
    // Some failures, such as a full disk, have already undone everything.
    if (database.isTransaction) database.exec('ROLLBACK');
    throw error;
  }
}

/** SQLite's codes for the problems a person can do something about. */
const BUSY = 5;
const CORRUPT = 11;
const NOT_A_DATABASE = 26;

/** Whether an error means that the file itself is damaged, and not that something got in the way. */
export function isDamage(error: unknown): boolean {
  // The rest of the number only says more about the same problem.
  const code = ((error as { errcode?: number }).errcode ?? 0) & 0xff;
  return error instanceof Damaged || code === CORRUPT || code === NOT_A_DATABASE;
}

function explained(error: unknown, file: string, { name, ifDamaged }: DatabaseOptions): unknown {
  const reason = reasonFor(error, ifDamaged);
  return reason
    ? new SavesProblem(`The ${name} ${file} cannot be used: ${reason}`, { cause: error })
    : error;
}

function reasonFor(error: unknown, ifDamaged: string): string | undefined {
  if (error instanceof SavesProblem) return error.message;
  if (error instanceof Damaged) return `it is damaged (${error.message}). ${ifDamaged}`;
  const { errcode } = error as { errcode?: number };
  if (errcode === BUSY) return 'another server is using it.';
  if (errcode === CORRUPT || errcode === NOT_A_DATABASE) return `it is damaged. ${ifDamaged}`;
  return undefined;
}
