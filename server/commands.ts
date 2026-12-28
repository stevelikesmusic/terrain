import { chmod, rm } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { join } from 'node:path';
import { SavesProblem } from './database.ts';
import type { Saves } from './saves.ts';
import type { SignIn } from './sign-in.ts';

/** What `pnpm invite` asks the running server. */
export interface Invitation {
  nickname: string;
  /** Whether to add this player. Asked for on purpose, so that a slip of the keyboard adds nobody. */
  isNew: boolean;
}

type Answer = { link: string } | { problem: string };

interface CommandOptions {
  saves: Saves;
  signIn: SignIn;
  now: () => number;
  /** Where players open the game. */
  address: string;
}

/**
 * Listens for commands from this user of this computer, through a file that nobody else can open. Nothing on the
 * network, and no web page, can reach it. Call this only once the saved game is open, which proves that no other
 * server is using the folder. Returns a function that stops listening.
 */
export async function listenForCommands(
  folder: string,
  options: CommandOptions,
): Promise<() => Promise<void>> {
  const file = fileIn(folder);
  const server = createServer(async (asked, response) => {
    let text = '';
    for await (const chunk of asked) text += chunk;
    response.end(JSON.stringify(answer(JSON.parse(text), options)));
  });
  // A server that was killed leaves its file behind.
  await rm(file, { force: true });
  // Private from the moment it exists.
  const usual = process.umask(0o177);
  try {
    await new Promise<void>((ready, failed) => {
      server.on('error', failed);
      server.listen(file, ready);
    });
  } finally {
    process.umask(usual);
  }
  await chmod(file, 0o600);
  return () => new Promise((closed) => server.close(() => closed()));
}

function answer({ nickname, isNew }: Invitation, options: CommandOptions): Answer {
  const { saves, signIn, now, address } = options;
  try {
    const player = isNew ? saves.addPlayer(nickname) : saves.playerNamed(nickname);
    if (!player)
      return {
        problem: `Nobody is called ${nickname}. To add a new player, put --new after the name.`,
      };
    const secret = signIn.makeLink(player, '', new Date(now()));
    // After the #, browsers keep it to themselves instead of sending it with the address.
    return { link: `${address}/sign-in#${secret}` };
  } catch (error) {
    if (error instanceof SavesProblem) return { problem: error.message };
    throw error;
  }
}

/** Asks the server that uses this folder for a link. */
export function askForLink(folder: string, invitation: Invitation): Promise<Answer> {
  return new Promise((answered) => {
    const asking = request({ socketPath: fileIn(folder), method: 'POST' }, async (response) => {
      let text = '';
      for await (const chunk of response) text += chunk;
      answered(JSON.parse(text));
    });
    asking.on('error', () =>
      answered({ problem: 'The server is not running here. Start it first, with pnpm dev.' }),
    );
    asking.end(JSON.stringify(invitation));
  });
}

const fileIn = (folder: string) => join(folder, 'commands.sock');
