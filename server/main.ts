import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readTuning } from '@terrain/shared/tuning/tuning.ts';
import { createApp, listenLocally } from './app.ts';
import { keepBackingUp } from './backups.ts';
import { checkFolderForCommands, listenForCommands } from './commands.ts';
import { dataFolder, inRepository, makePrivate } from './folders.ts';
import { Gate } from './gate.ts';
import { openSaves, type Saves, SavesProblem } from './saves.ts';
import { openSignIn, type SignIn } from './sign-in.ts';
import { openWorld } from './sockets.ts';
import { recordTuning } from './tuning-history.ts';

// What the server writes is for this user of the computer alone.
process.umask(0o077);

const port = Number(process.env.PORT ?? 3000);
const tuningFile = process.env.TERRAIN_TUNING ?? inRepository('shared/tuning/tuning.json');

const read = readTuning(await readFile(tuningFile, 'utf8'));
if (!read.ok) {
  console.error(`The game cannot start until ${tuningFile} is fixed:`);
  for (const problem of read.problems) console.error(`- ${problem}`);
  process.exit(1);
}
const { tuning } = read;

const { saves, signIn } = openOrStop();
const history = join(dataFolder, 'tuning-history.jsonl');
try {
  for (const { setting, from, to } of await recordTuning(history, tuning, new Date()))
    if (from !== null) console.log(`${setting} changed from ${from} to ${to}`);
} catch (error) {
  console.error('The history of settings could not be written. The game starts anyway:', error);
}

const gate = new Gate(signIn, { overHttps: false, now: Date.now });
const app = createApp({
  clientFolder: inRepository('client/dist'),
  lengths: tuning.sky,
  now: Date.now,
  gate,
  saves,
});
const saveAll = openWorld(app, {
  ...tuning.connection,
  ...tuning.saving,
  pace: tuning.movement,
  saves,
  signIn,
  gate,
});

keepBackingUp(saves);

for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    saveAll();
    signIn.close();
    saves.close();
    process.exit(0);
  });

const address = await listenLocally(app, port);
await listenForCommands(dataFolder, { saves, signIn, now: Date.now, address });
console.log(`Terrain is at ${address}`);

function openOrStop(): { saves: Saves; signIn: SignIn } {
  try {
    checkFolderForCommands(dataFolder);
    makePrivate(dataFolder);
    const saves = openSaves(dataFolder, tuning.saving);
    return { saves, signIn: openSignIn(dataFolder, saves) };
  } catch (error) {
    if (!(error instanceof SavesProblem)) throw error;
    console.error(error.message);
    process.exit(1);
  }
}
