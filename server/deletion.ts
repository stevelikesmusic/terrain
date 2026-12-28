import type { Saves } from './saves.ts';
import type { SignIn } from './sign-in.ts';

interface Game {
  saves: Saves;
  signIn: SignIn;
}

export function deletePlayer({ signIn }: Game, player: string): { unreadable: string[] } {
  signIn.shutOut(player);
  return { unreadable: [] };
}

export function finishDeletions(_game: Game): { unreadable: string[] } {
  return { unreadable: [] };
}
