import {
  closeSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readdirSync,
  renameSync,
  rmSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { checkForDamage, isDamage } from './database.ts';
import { erase, hasAny } from './erase.ts';

export interface BackupSettings {
  backUpEveryMinutes: number;
  /** The newest backups are all kept. */
  latestBackupsToKeep: number;
  /** The last backup of each day is also kept, for this many days that have any. */
  daysOfBackupsToKeep: number;
}

/** The names of the backups that may still hold someone who was deleted. */
export interface Uncleaned {
  /** Nobody can read these any more, us included. */
  damaged: string[];
  /** Nothing is wrong with these, but something such as a full disk got in the way. Trying again can finish them. */
  unfinished: string[];
}

/** A regular backup, such as `2030-01-31T09-05-00-000Z.db`. Only these are ever removed. */
const REGULAR = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z$/;

/** Complete copies of the saved game. Any one of them can take its place. */
export class Backups {
  readonly #database: DatabaseSync;
  readonly #folder: string;
  readonly #settings: BackupSettings;

  constructor(database: DatabaseSync, folder: string, settings: BackupSettings) {
    this.#database = database;
    this.#folder = folder;
    this.#settings = settings;
  }

  make(name: string) {
    mkdirSync(this.#folder, { recursive: true });
    this.#removeUnfinished();
    writeWhole(this.#fileOf(name), (part) => {
      this.#database.prepare('VACUUM INTO ?').run(part);
    });
  }

  makeIfDue(now: Date) {
    const last = this.#regular(now)[0];
    const due = now.getTime() - this.#settings.backUpEveryMinutes * 60_000;
    if (last && last > nameOf(new Date(due))) return;
    this.make(nameOf(now));
    this.#removeOld(now);
  }

  /** Removes every trace of these players from every backup, and says which ones it could not clean. */
  erase(players: readonly string[]): Uncleaned {
    mkdirSync(this.#folder, { recursive: true });
    this.#removeUnfinished();
    const uncleaned: Uncleaned = { damaged: [], unfinished: [] };
    for (const file of readdirSync(this.#folder)) {
      if (!file.endsWith('.db')) continue;
      try {
        eraseFrom(join(this.#folder, file), players);
      } catch (error) {
        uncleaned[isDamage(error) ? 'damaged' : 'unfinished'].push(file);
      }
    }
    return uncleaned;
  }

  /** Failed backups leave these behind. The saved game is locked, so nobody else is still writing one. */
  #removeUnfinished() {
    for (const file of readdirSync(this.#folder))
      if (/\.db\.part(-journal)?$/.test(file)) rmSync(join(this.#folder, file));
  }

  #removeOld(now: Date) {
    const newestFirst = this.#regular(now);
    const lastOfDay = newestFirst.filter((name, i) => dayOf(name) !== dayOf(newestFirst[i - 1]));
    const kept = new Set([
      ...newestFirst.slice(0, this.#settings.latestBackupsToKeep),
      ...lastOfDay.slice(0, this.#settings.daysOfBackupsToKeep),
    ]);
    for (const name of newestFirst) if (!kept.has(name)) rmSync(this.#fileOf(name));
  }

  /** The regular backups up to now, newest first. Any from the future were made while the clock was wrong. */
  #regular(now: Date): string[] {
    mkdirSync(this.#folder, { recursive: true });
    return readdirSync(this.#folder)
      .filter((file) => file.endsWith('.db'))
      .map((file) => file.slice(0, -'.db'.length))
      .filter((name) => REGULAR.test(name) && name <= nameOf(now))
      .sort()
      .reverse();
  }

  #fileOf(name: string) {
    return join(this.#folder, `${name}.db`);
  }
}

/** Puts a cleaned copy in the place of a backup, so that there is a whole one at every moment. */
function eraseFrom(file: string, players: readonly string[]) {
  const backup = new DatabaseSync(file);
  try {
    checkForDamage(backup);
    if (!hasAny(backup, players)) return;
    writeWhole(file, (part) => {
      backup.prepare('VACUUM INTO ?').run(part);
      const copy = new DatabaseSync(part);
      try {
        erase(copy, players);
      } finally {
        copy.close();
      }
    });
  } finally {
    backup.close();
  }
}

/** Gives a file its name only when it is complete, so a crash never leaves half a backup that looks whole. */
function writeWhole(file: string, write: (part: string) => void) {
  const part = `${file}.part`;
  try {
    write(part);
    flush(part);
  } catch (error) {
    // Half a file would keep a full disk full.
    rmSync(part, { force: true });
    throw error;
  }
  renameSync(part, file);
  flush(dirname(file));
}

/** Waits until a file, or the list of files in a folder, is really on the disk. */
function flush(path: string) {
  const open = openSync(path, 'r');
  try {
    fsyncSync(open);
  } finally {
    closeSync(open);
  }
}

/** Makes a backup now if one is due, and looks again every minute for as long as the server runs. */
export function keepBackingUp(saves: { backUpIfDue(now: Date): void }) {
  const backUp = () => {
    try {
      saves.backUpIfDue(new Date());
    } catch (error) {
      console.error('The backup failed. The game goes on, and tries again in a minute:', error);
    }
  };
  backUp();
  setInterval(backUp, 60_000);
}

/** Names sort by time, and hold no colons because some disks refuse them. */
const nameOf = (time: Date) => time.toISOString().replace(/[:.]/g, '-');
const dayOf = (name = '') => name.slice(0, 'YYYY-MM-DD'.length);
