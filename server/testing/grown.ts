import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openSaves } from '../saves.ts';

/**
 * From now on, every player who is added to the saved game in this folder has a grown creature, so that a test of
 * something else need not wait for it to hatch and grow up. Call it before the server starts, which locks the file.
 */
export function everyoneIsGrown(folder: string) {
  mkdirSync(folder, { recursive: true });
  const settings = { backUpEveryMinutes: 60, latestBackupsToKeep: 1, daysOfBackupsToKeep: 1 };
  openSaves(folder, settings).close();
  const file = new DatabaseSync(join(folder, 'terrain.db'));
  file.exec(`CREATE TRIGGER IF NOT EXISTS grown AFTER INSERT ON players
    BEGIN INSERT INTO growth VALUES (new.id, 1); END`);
  file.close();
}
