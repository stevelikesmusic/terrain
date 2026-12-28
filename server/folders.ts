import { chmodSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const inRepository = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));

/** Everything the server writes: the saved game, its backups, who is signed in, and the history of settings. */
export const dataFolder = process.env.TERRAIN_DATA ?? inRepository('data');

/** Lets only this user of the computer into the folder, and so into files made before the server saw to that. */
export function makePrivate(folder: string) {
  mkdirSync(folder, { recursive: true });
  chmodSync(folder, 0o700);
}
