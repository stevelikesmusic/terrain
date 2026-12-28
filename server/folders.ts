import { fileURLToPath } from 'node:url';

export const inRepository = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));

/** Everything the server writes: the saved game, its backups, who is signed in, and the history of settings. */
export const dataFolder = process.env.TERRAIN_DATA ?? inRepository('data');
