import type { Uncleaned } from './backups.ts';
import { SavesProblem } from './database.ts';
import type { Saves } from './saves.ts';
import type { SignIn } from './sign-in.ts';

interface Game {
  saves: Saves;
  signIn: SignIn;
}

/**
 * Deletes a player for good: from the game, the saved game, who is signed in, and every backup. If it is cut short,
 * `finishDeletions` completes it.
 */
export function deletePlayer(game: Game, player: string): Uncleaned {
  // First, and on the disk before anything else, so that from here on they are gone whatever happens.
  game.signIn.shutOut(player);
  try {
    return finishDeletions(game);
  } catch (error) {
    throw new SavesProblem(
      'That failed halfway. They can no longer play, but not everything of theirs is erased yet. Make some room on the disk and start the server again to finish it.',
      { cause: error },
    );
  }
}

/**
 * Erases everyone who was ever deleted from wherever they still are. Do this before letting anyone in: the server
 * may have stopped in the middle of a deletion, or someone may have gone back to an older saved game.
 */
export function finishDeletions({ saves, signIn }: Game): Uncleaned {
  const players = signIn.deletedPlayers();
  if (players.length === 0) return { damaged: [], unfinished: [] };
  signIn.wipeTraces();
  return saves.erase(players);
}
