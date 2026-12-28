import { deletePlayer } from '../deletion.ts';
import { openSaves } from '../saves.ts';
import { openSignIn } from '../sign-in.ts';

// Deletes a player in a process of its own, so that a test can kill it on the way.
const [folder = '', player = ''] = process.argv.slice(2);
const saves = openSaves(folder, {
  backUpEveryMinutes: 60,
  latestBackupsToKeep: 100,
  daysOfBackupsToKeep: 1,
});
const signIn = openSignIn(folder, saves);
console.log('starting');
deletePlayer({ saves, signIn }, player);
console.log('done');
