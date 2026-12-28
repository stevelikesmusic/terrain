import type { Place } from '@terrain/shared/movement/walk.ts';

export interface BackupSettings {
  backUpEveryMinutes: number;
  /** The newest backups are all kept. */
  latestBackupsToKeep: number;
  /** Beyond those, the last backup of each of this many days is kept. */
  daysOfBackupsToKeep: number;
}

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
  _folder: string,
  _settings: BackupSettings,
  _upgrades?: readonly string[],
): Saves {
  throw new Error('not built yet');
}
