import type { DatabaseSync } from 'node:sqlite';
import { allOrNothing } from './database.ts';

/**
 * Where a database of any format names a player. Every table that holds something of a player's calls the column
 * for their id `player`, so that nothing is missed in formats older or newer than this code.
 */
function placesToLook(database: DatabaseSync): { table: string; column: string }[] {
  return database
    .prepare(
      `SELECT tables.name AS "table", columns.name AS "column"
       FROM sqlite_master AS tables, pragma_table_info(tables.name) AS columns
       WHERE tables.type = 'table'
         AND (columns.name = 'player' OR (tables.name = 'players' AND columns.name = 'id'))`,
    )
    .all()
    .map(({ table, column }) => ({ table: String(table), column: String(column) }));
}

/** Whether anything of these players is in the database. */
export function hasAny(database: DatabaseSync, players: readonly string[]): boolean {
  return placesToLook(database).some(({ table, column }) => {
    const find = database.prepare(`SELECT 1 FROM "${table}" WHERE "${column}" = ?`);
    return players.some((player) => find.get(player));
  });
}

/** Removes everything of these players from the database, and then every trace of it from the file. */
export function erase(database: DatabaseSync, players: readonly string[]) {
  allOrNothing(database, () => {
    for (const { table, column } of placesToLook(database)) {
      const remove = database.prepare(`DELETE FROM "${table}" WHERE "${column}" = ?`);
      for (const player of players) remove.run(player);
    }
  });
  wipeTraces(database);
}

/** SQLite leaves what was deleted in the file until something else needs the room. This writes the file anew. */
export function wipeTraces(database: DatabaseSync) {
  database.exec(`
    PRAGMA temp_store = MEMORY;
    VACUUM;
    PRAGMA wal_checkpoint(TRUNCATE);
  `);
}
