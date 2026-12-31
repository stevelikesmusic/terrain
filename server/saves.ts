import { randomUUID } from 'node:crypto';
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { Design } from '@terrain/shared/design/format.ts';
import { loadDesign, saveDesign } from '@terrain/shared/design/save.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import { type BackupSettings, Backups, type Uncleaned } from './backups.ts';
import { allOrNothing, openDatabase, SavesProblem } from './database.ts';
import { erase } from './erase.ts';
import type { BrowsedBite, PickedFruit, SavedFood, SavedWater } from './needs/living.ts';

export { SavesProblem } from './database.ts';

/**
 * The steps that build the save format, oldest first. A saved game remembers how many it has had.
 * Never change or remove one that has reached `main`: add another.
 */
export const UPGRADES: readonly string[] = [
  `CREATE TABLE places (
    player TEXT PRIMARY KEY,
    x REAL NOT NULL,
    z REAL NOT NULL,
    heading REAL NOT NULL
  ) STRICT, WITHOUT ROWID`,
  // The one place saved before there were players belonged to nobody. A player's name is what counts as the same one.
  `CREATE TABLE players (
    id TEXT PRIMARY KEY,
    nickname TEXT NOT NULL,
    name TEXT NOT NULL UNIQUE
  ) STRICT, WITHOUT ROWID;
  DELETE FROM places`,
  // The body that a player plays as, as `saveDesign` writes it. Without a row, they are the first creature.
  `CREATE TABLE creatures (
    player TEXT PRIMARY KEY,
    design TEXT NOT NULL
  ) STRICT, WITHOUT ROWID`,
  // What a creature has of water, as `SavedWater`. Without a row, it is full.
  `CREATE TABLE water (
    player TEXT PRIMARY KEY,
    share REAL NOT NULL,
    thirst REAL NOT NULL
  ) STRICT, WITHOUT ROWID`,
  // What a creature has of food, as `SavedFood`. Without a row, its stomach is full.
  `CREATE TABLE food (
    player TEXT PRIMARY KEY,
    share REAL NOT NULL,
    digesting REAL NOT NULL,
    hunger REAL NOT NULL
  ) STRICT, WITHOUT ROWID`,
  // The fruit that is picked in the valley, as `PickedFruit`. It is nobody's, so no player is named.
  `CREATE TABLE picked (
    plant INTEGER NOT NULL,
    fruit INTEGER NOT NULL,
    due REAL NOT NULL,
    PRIMARY KEY (plant, fruit)
  ) STRICT, WITHOUT ROWID`,
  // The bites of grass and leaves that are gone, as `BrowsedBite`. They are nobody's either.
  `CREATE TABLE browsed (
    source TEXT NOT NULL,
    at INTEGER NOT NULL,
    part INTEGER NOT NULL,
    due REAL NOT NULL,
    PRIMARY KEY (source, at, part)
  ) STRICT, WITHOUT ROWID`,
];

const MOST_NICKNAME_LETTERS = 20;
const GO_BACK = 'The README says how to go back to a backup.';

/** The saved game: one database file, with its backups in a folder beside it. */
export interface Saves {
  /** Adds a player and returns their id, which is random and never used again for anyone else. */
  addPlayer(nickname: string): string;
  /** Everyone, by nickname. */
  players(): { id: string; nickname: string }[];
  playerNamed(nickname: string): string | undefined;
  nicknameOf(player: string): string | undefined;
  placeOf(player: string): Place | undefined;
  /** Saves all of these or, if anything goes wrong, none. Leaves out anyone who is not a player. */
  savePlaces(places: ReadonlyMap<string, Place>): void;
  /** The body this player made, or undefined when they haven't made one. */
  creatureOf(player: string): Design | undefined;
  /** Saves it at once, in place of the one before. Returns false when there is no such player. */
  saveCreature(player: string, design: Design): boolean;
  /** What this player's creature had of water, or undefined when it has never been saved. */
  waterOf(player: string): SavedWater | undefined;
  /** As `savePlaces` does. */
  saveWater(water: ReadonlyMap<string, SavedWater>): void;
  /** What this player's creature had of food, or undefined when it has never been saved. */
  foodOf(player: string): SavedFood | undefined;
  /** As `savePlaces` does. */
  saveFood(food: ReadonlyMap<string, SavedFood>): void;
  /** The fruit that was picked in the valley when it was last saved. */
  picked(): PickedFruit[];
  /** Saves these in place of what was there. */
  savePicked(picked: readonly PickedFruit[]): void;
  /** The bites of grass and leaves that were gone when the game was last saved. */
  browsed(): BrowsedBite[];
  /** Saves these in place of what was there. */
  saveBrowsed(browsed: readonly BrowsedBite[]): void;
  /**
   * Removes every trace of these players from the saved game and its backups. Returns the names of the backups that
   * could not be cleaned, and why.
   */
  erase(players: readonly string[]): Uncleaned;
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
  const backupsOf = (database: DatabaseSync) =>
    new Backups(database, join(folder, 'backups'), settings);
  const database = openDatabase(file, {
    name: 'saved game',
    ifDamaged: GO_BACK,
    upgrades,
    beforeUpgrade: (old, had) => backupsOf(old).make(`before-upgrade-${had}-to-${upgrades.length}`),
  });
  const backups = backupsOf(database);
  const picked = (): PickedFruit[] =>
    database
      .prepare('SELECT plant, fruit, due FROM picked ORDER BY plant, fruit')
      .all()
      .map(({ plant, fruit, due }) => ({
        plant: Number(plant),
        fruit: Number(fruit),
        due: Number(due),
      }));

  const browsed = (): BrowsedBite[] =>
    database
      .prepare('SELECT source, at, part, due FROM browsed ORDER BY source, at, part')
      .all()
      .map(({ source, at, part, due }) => ({
        source: String(source),
        at: Number(at),
        part: Number(part),
        due: Number(due),
      }));

  return {
    addPlayer(nickname) {
      const shown = nickname.trim();
      const letters = [...shown].length;
      if (letters === 0 || letters > MOST_NICKNAME_LETTERS || /\p{C}/u.test(shown))
        throw new SavesProblem(
          `A nickname has 1 to ${MOST_NICKNAME_LETTERS} letters, all on one line.`,
        );
      if (this.playerNamed(shown)) throw new SavesProblem('Another player has that nickname.');
      const id = randomUUID();
      database.prepare('INSERT INTO players VALUES (?, ?, ?)').run(id, shown, sameName(shown));
      return id;
    },
    players: () =>
      database
        .prepare('SELECT id, nickname FROM players ORDER BY name')
        .all()
        .map((row) => ({ id: String(row.id), nickname: String(row.nickname) })),
    playerNamed(nickname) {
      const row = database
        .prepare('SELECT id FROM players WHERE name = ?')
        .get(sameName(nickname.trim()));
      return row && String(row.id);
    },
    nicknameOf(player) {
      const row = database.prepare('SELECT nickname FROM players WHERE id = ?').get(player);
      return row && String(row.nickname);
    },
    placeOf(player) {
      const row = database.prepare('SELECT x, z, heading FROM places WHERE player = ?').get(player);
      return row && { x: Number(row.x), z: Number(row.z), heading: Number(row.heading) };
    },
    savePlaces(places) {
      // Leaving out places that did not change means an idle game does not wear out the disk.
      const save = database.prepare(
        `INSERT INTO places SELECT id, ?, ?, ? FROM players WHERE id = ? ON CONFLICT DO UPDATE
         SET x = excluded.x, z = excluded.z, heading = excluded.heading
         WHERE x <> excluded.x OR z <> excluded.z OR heading <> excluded.heading`,
      );
      allOrNothing(database, () => {
        for (const [player, { x, z, heading }] of places) save.run(x, z, heading, player);
      });
    },
    creatureOf(player) {
      const row = database.prepare('SELECT design FROM creatures WHERE player = ?').get(player);
      const loaded = row && loadDesign(String(row.design));
      if (loaded && !loaded.ok) {
        // It stays in the saved game as it is, and its player can go on playing meanwhile.
        const [problem] = loaded.problems;
        console.error(`A saved creature cannot be read: ${problem?.at} ${problem?.why}`);
      }
      return loaded?.ok ? loaded.design : undefined;
    },
    saveCreature(player, design) {
      const { changes } = database
        .prepare(
          `INSERT INTO creatures SELECT id, ? FROM players WHERE id = ?
           ON CONFLICT DO UPDATE SET design = excluded.design`,
        )
        .run(saveDesign(design), player);
      return changes > 0;
    },
    waterOf(player) {
      const row = database.prepare('SELECT share, thirst FROM water WHERE player = ?').get(player);
      return row && { share: Number(row.share), thirst: Number(row.thirst) };
    },
    saveWater(water) {
      const save = database.prepare(
        `INSERT INTO water SELECT id, ?, ? FROM players WHERE id = ? ON CONFLICT DO UPDATE
         SET share = excluded.share, thirst = excluded.thirst
         WHERE share <> excluded.share OR thirst <> excluded.thirst`,
      );
      allOrNothing(database, () => {
        for (const [player, { share, thirst }] of water) save.run(share, thirst, player);
      });
    },
    foodOf(player) {
      const row = database
        .prepare('SELECT share, digesting, hunger FROM food WHERE player = ?')
        .get(player);
      return (
        row && {
          share: Number(row.share),
          digesting: Number(row.digesting),
          hunger: Number(row.hunger),
        }
      );
    },
    saveFood(food) {
      const save = database.prepare(
        `INSERT INTO food SELECT id, ?, ?, ? FROM players WHERE id = ? ON CONFLICT DO UPDATE
         SET share = excluded.share, digesting = excluded.digesting, hunger = excluded.hunger
         WHERE share <> excluded.share OR digesting <> excluded.digesting OR hunger <> excluded.hunger`,
      );
      allOrNothing(database, () => {
        for (const [player, { share, digesting, hunger }] of food)
          save.run(share, digesting, hunger, player);
      });
    },
    picked,
    browsed,
    saveBrowsed(now) {
      const line = ({ source, at, part, due }: BrowsedBite) => `${source} ${at} ${part} ${due}`;
      const lines = (all: readonly BrowsedBite[]) => all.map(line).sort().join();
      if (lines(now) === lines(browsed())) return;
      const save = database.prepare('INSERT INTO browsed VALUES (?, ?, ?, ?)');
      allOrNothing(database, () => {
        database.exec('DELETE FROM browsed');
        for (const { source, at, part, due } of now) save.run(source, at, part, due);
      });
    },
    savePicked(now) {
      const line = ({ plant, fruit, due }: PickedFruit) => `${plant} ${fruit} ${due}`;
      // An idle game does not wear out the disk.
      const lines = (all: readonly PickedFruit[]) => all.map(line).sort().join();
      if (lines(now) === lines(picked())) return;
      const save = database.prepare('INSERT INTO picked VALUES (?, ?, ?)');
      allOrNothing(database, () => {
        database.exec('DELETE FROM picked');
        for (const { plant, fruit, due } of now) save.run(plant, fruit, due);
      });
    },
    erase(players) {
      erase(database, players);
      return backups.erase(players);
    },
    backUpIfDue: (now) => backups.makeIfDue(now),
    close: () => database.close(),
  };
}

/** Nicknames that differ only in capitals or in how an accent is stored are the same. */
const sameName = (nickname: string) => nickname.normalize('NFKC').toLowerCase();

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
