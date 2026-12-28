import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

export interface BackupSettings {
  backUpEveryMinutes: number;
  /** The newest backups are all kept. */
  latestBackupsToKeep: number;
  /** The last backup of each day is also kept, for this many days that have any. */
  daysOfBackupsToKeep: number;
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
    const file = this.#fileOf(name);
    // It gets its name only when complete, so a crash never leaves half a backup that looks whole.
    const part = `${file}.part`;
    this.#database.prepare('VACUUM INTO ?').run(part);
    renameSync(part, file);
  }

  makeIfDue(now: Date) {
    const last = this.#regular(now)[0];
    const due = now.getTime() - this.#settings.backUpEveryMinutes * 60_000;
    if (last && last > nameOf(new Date(due))) return;
    this.make(nameOf(now));
    this.#removeOld(now);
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
