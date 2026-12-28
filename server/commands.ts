import { chmod, rm } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { join } from 'node:path';
import { newComplaints } from './complaints.ts';
import { SavesProblem } from './database.ts';
import type { Saves } from './saves.ts';
import type { SignIn } from './sign-in.ts';

/** What `pnpm invite` asks the running server. */
export interface Invitation {
  nickname: string;
  /** Whether to add this player. Asked for on purpose, so that a slip of the keyboard adds nobody. */
  isNew: boolean;
}

/** What `pnpm admin` asks. It is a different question, so that inviting a player can never give this out. */
const ADMINISTRATOR = { administrator: true };

type Answer = { link: string } | { problem: string };

interface CommandOptions {
  saves: Saves;
  signIn: SignIn;
  now: () => number;
  /** Where players open the game. */
  address: string;
  /** Makes a link to the administrator's page. */
  administratorLink: () => string;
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
  const complain = newComplaints('A command failed. The game goes on:');
  const server = createServer(async (asked, response) => {
    let result: Answer;
    try {
      let text = '';
      for await (const chunk of asked) text += chunk;
      const command = parse(text);
      result =
        command?.administrator === true
          ? { link: options.administratorLink() }
          : answer(invitationIn(command), options);
    } catch (error) {
      if (!(error instanceof SavesProblem)) complain(error);
      const problem = 'That did not work. The window where the server runs says why.';
      result = { problem: error instanceof SavesProblem ? error.message : problem };
    }
    response.end(JSON.stringify(result));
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
  const player = isNew ? saves.addPlayer(nickname) : saves.playerNamed(nickname);
  if (!player)
    throw new SavesProblem(
      `Nobody is called ${nickname}. To add a new player, put --new after the name.`,
    );
  const secret = signIn.makeLink(player, '', new Date(now()));
  // After the #, browsers keep it to themselves instead of sending it with the address.
  return { link: `${address}/sign-in#${secret}` };
}

function parse(text: string): Record<string, unknown> | undefined {
  try {
    return JSON.parse(text) ?? undefined;
  } catch {
    return undefined;
  }
}

function invitationIn(asked: Record<string, unknown> | undefined): Invitation {
  const { nickname, isNew } = asked ?? {};
  if (typeof nickname !== 'string' || typeof isNew !== 'boolean')
    throw new SavesProblem('The server did not understand that. Use pnpm invite.');
  return { nickname, isNew };
}

/** Asks the server that uses this folder for a link. */
export const askForLink = (folder: string, invitation: Invitation) => send(folder, invitation);

function send(folder: string, command: object): Promise<Answer> {
  return new Promise((answered) => {
    const asking = request({ socketPath: fileIn(folder), method: 'POST' }, async (response) => {
      let text = '';
      for await (const chunk of response) text += chunk;
      answered(JSON.parse(text));
    });
    asking.on('error', () =>
      answered({ problem: 'The server is not running here. Start it first, with pnpm dev.' }),
    );
    asking.end(JSON.stringify(command));
  });
}

const fileIn = (folder: string) => join(folder, 'commands.sock');

/** The operating system allows no longer path for a file that programs talk through. Linux allows a little more. */
const MOST_PATH_BYTES = 103;

/** Throws if the file for commands cannot be in this folder. */
export function checkFolderForCommands(folder: string) {
  if (Buffer.byteLength(fileIn(folder)) > MOST_PATH_BYTES)
    throw new SavesProblem(
      `The path of the data folder ${folder} is too long. Set TERRAIN_DATA to a folder with a shorter one.`,
    );
}

/** Asks the server that uses this folder for a link to the administrator's page. */
export const askForAdministratorLink = (folder: string) => send(folder, ADMINISTRATOR);
