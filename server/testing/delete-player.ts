import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { deletePlayer } from '../deletion.ts';
import { openSaves } from '../saves.ts';
import { openSignIn } from '../sign-in.ts';

// Deletes a player in a process of its own, which kills itself just before the step it is told to. Every call that can
// change a file is a step. Without a step to stop at, it finishes and says how many there were.
const [folder = '', player = '', stopBefore = '0'] = process.argv.slice(2);
const saves = openSaves(folder, {
  backUpEveryMinutes: 60,
  latestBackupsToKeep: 100,
  daysOfBackupsToKeep: 1,
});
const signIn = openSignIn(folder, saves);

let steps = 0;
function countSteps<Name extends string>(owner: Record<Name, unknown>, ...names: Name[]) {
  for (const name of names) {
    const real = owner[name] as (...args: unknown[]) => unknown;
    owner[name] = function (this: unknown, ...args: unknown[]) {
      if (++steps === Number(stopBefore)) process.kill(process.pid, 'SIGKILL');
      return real.apply(this, args);
    };
  }
}
const memory = new DatabaseSync(':memory:');
const statement = Object.getPrototypeOf(memory.prepare('SELECT 1'));
memory.close();
countSteps(DatabaseSync.prototype as never, 'exec', 'close');
countSteps(statement, 'run');
countSteps(fs as never, 'renameSync', 'rmSync', 'fsyncSync');
syncBuiltinESMExports();

deletePlayer({ saves, signIn }, player);
console.log(steps);
