import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readTuning } from '@terrain/shared/tuning/tuning.ts';
import { createAdministrator } from './administrator.ts';
import { createApp, listenLocally } from './app.ts';
import { keepBackingUp } from './backups.ts';
import { checkFolderForCommands, listenForCommands } from './commands.ts';
import { finishDeletions } from './deletion.ts';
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

try {
  const { damaged, unfinished } = finishDeletions({ saves, signIn });
  if (unfinished.length > 0)
    console.error(
      `A player who was deleted is still in these backups, because something such as a full disk got in the way: ${unfinished.join(', ')}. Make some room, and the next start tries again.`,
    );
  if (damaged.length > 0)
    console.error(
      `These backups are damaged, and may still hold a player who was deleted: ${damaged.join(', ')}. Nothing can clean or use them, so remove them.`,
    );
} catch (error) {
  // They are kept out all the same, so everyone else can play.
  console.error(
    'A player who was deleted is not erased completely. The next start tries again:',
    error,
  );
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

const address = await listenLocally(app, port).catch((error) => {
  if (error.code !== 'EADDRINUSE') throw error;
  console.error(
    `Port ${port} is in use, perhaps by another Terrain server. Stop that one, or set PORT to another number.`,
  );
  process.exit(1);
});
const administrator = createAdministrator({
  saves,
  signIn,
  now: Date.now,
  gameAddress: address,
});
// A port of its own, and always for this computer only: the one after the game's, or any other if that one is taken.
// The link says which.
const administratorAddress = await listenLocally(administrator.server, port && port + 1).catch(() =>
  listenLocally(administrator.server, 0),
);
await listenForCommands(dataFolder, {
  saves,
  signIn,
  now: Date.now,
  address,
  administratorLink: () => `${administratorAddress}/#${administrator.makeLink()}`,
});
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
