import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { readTuning } from '@terrain/shared/tuning/tuning.ts';
import { createAdministrator } from './administrator.ts';
import { createApp, listen } from './app.ts';
import { keepBackingUp } from './backups.ts';
import { checkFolderForCommands, listenForCommands } from './commands.ts';
import { Connections } from './connections.ts';
import { finishDeletions } from './deletion.ts';
import { dataFolder, inRepository, makePrivate } from './folders.ts';
import { Gate } from './gate.ts';
import { homeAddress } from './home.ts';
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

const { saves, signIn, home } = openOrStop();
const history = join(dataFolder, 'tuning-history.jsonl');
try {
  for (const { setting, from, to } of await recordTuning(history, tuning, new Date()))
    if (from !== null) console.log(`${setting} changed from ${from} to ${to}`);
} catch (error) {
  console.error('The history of settings could not be written. The game starts anyway:', error);
}

try {
  const { uncleaned } = finishDeletions({ saves, signIn });
  if (uncleaned.length > 0)
    console.error(
      `These backups can't be read, and may still hold a player who was deleted: ${uncleaned.join(', ')}. Remove them if you can do without them.`,
    );
} catch (error) {
  // They are kept out all the same, so everyone else can play.
  console.error(
    'A player who was deleted is not erased completely. The next start tries again:',
    error,
  );
}

const connections = new Connections(tuning.connection);
const gate = new Gate(signIn, { overHttps: false, now: Date.now, connections, home });
const app = createApp({
  clientFolder: inRepository('client/dist'),
  lengths: tuning.sky,
  now: Date.now,
  gate,
  saves,
  connections,
  limits: tuning.connection,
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

const address = await listen(app, port, home);
const administrator = createAdministrator({
  saves,
  signIn,
  now: Date.now,
  gameAddress: address,
});
// A port of its own, next to the game's, and always for this computer only.
const administratorAddress = await listen(administrator.server, port && port + 1);
await listenForCommands(dataFolder, {
  saves,
  signIn,
  now: Date.now,
  address,
  administratorLink: () => `${administratorAddress}/#${administrator.makeLink()}`,
});
if (home)
  console.log(
    'Everyone on your home network can reach the game, though only signed-in devices get in. What it sends there is not encrypted, so use this for tests only.',
  );
console.log(`Terrain is at ${address}`);

function openOrStop(): { saves: Saves; signIn: SignIn; home: string | undefined } {
  try {
    const home = homeAddress(process.env.TERRAIN_HOME_NETWORK, networkInterfaces());
    checkFolderForCommands(dataFolder);
    makePrivate(dataFolder);
    const saves = openSaves(dataFolder, tuning.saving);
    return { saves, signIn: openSignIn(dataFolder, saves), home };
  } catch (error) {
    if (!(error instanceof SavesProblem)) throw error;
    console.error(error.message);
    process.exit(1);
  }
}
