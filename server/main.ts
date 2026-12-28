import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readTuning } from '@terrain/shared/tuning/tuning.ts';
import { createApp, listenLocally } from './app.ts';
import { openSaves, type Saves, SavesProblem } from './saves.ts';
import { openWorld } from './sockets.ts';
import { recordTuning } from './tuning-history.ts';

const inRepository = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));

const port = Number(process.env.PORT ?? 3000);
const tuningFile = process.env.TERRAIN_TUNING ?? inRepository('shared/tuning/tuning.json');
/** Everything the server writes: the saved game, its backups, and the history of settings. */
const dataFolder = process.env.TERRAIN_DATA ?? inRepository('data');

const read = readTuning(await readFile(tuningFile, 'utf8'));
if (!read.ok) {
  console.error(`The game cannot start until ${tuningFile} is fixed:`);
  for (const problem of read.problems) console.error(`- ${problem}`);
  process.exit(1);
}
const { tuning } = read;

const history = join(dataFolder, 'tuning-history.jsonl');
for (const { setting, from, to } of await recordTuning(history, tuning, new Date()))
  if (from !== null) console.log(`${setting} changed from ${from} to ${to}`);

const app = createApp({
  clientFolder: inRepository('client/dist'),
  lengths: tuning.sky,
  now: Date.now,
});
const saves = openSavesOrStop();
const saveAll = openWorld(
  app,
  { ...tuning.connection, ...tuning.saving, pace: tuning.movement },
  saves,
);

const backUp = () => {
  try {
    saves.backUpIfDue(new Date());
  } catch (error) {
    console.error('The backup failed. The game goes on, and tries again in a minute:', error);
  }
};
backUp();
setInterval(backUp, 60_000);

for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    saveAll();
    saves.close();
    process.exit(0);
  });

console.log(`Terrain is at ${await listenLocally(app, port)}`);

function openSavesOrStop(): Saves {
  try {
    return openSaves(dataFolder, tuning.saving);
  } catch (error) {
    if (!(error instanceof SavesProblem)) throw error;
    console.error(error.message);
    console.error('The README says how to go back to a backup.');
    process.exit(1);
  }
}
