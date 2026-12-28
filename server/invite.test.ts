import { spawn } from 'node:child_process';
import { chmod, mkdtemp, rm, stat } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { listenForCommands } from './commands.ts';
import { type Game, startGame } from './testing/game-server.ts';

let game: Game;
let closeCommands: () => Promise<void>;

beforeEach(async () => {
  game = await startGame();
  closeCommands = await listenForCommands(game.folder, {
    saves: game.saves,
    signIn: game.signIn,
    now: () => game.clock.now,
    address: 'http://127.0.0.1:3000',
    administratorLink: () => 'not for players',
  });
});
afterEach(async () => {
  await closeCommands();
  await game.listen();
  await game.close();
});

/** Runs the real command, as someone in a terminal on this computer would. */
function invite(args: string[], folder = game.folder) {
  const command = spawn(
    process.execPath,
    [fileURLToPath(new URL('invite.ts', import.meta.url)), ...args],
    { env: { ...process.env, TERRAIN_DATA: folder } },
  );
  let said = '';
  command.stdout.on('data', (chunk) => {
    said += chunk;
  });
  command.stderr.on('data', (chunk) => {
    said += chunk;
  });
  return new Promise<{ said: string; code: number | null }>((done) =>
    command.on('close', (code) => done({ said, code })),
  );
}
const linkIn = (said: string) =>
  /http:\/\/127\.0\.0\.1:3000\/sign-in#([\w-]{43})\s/.exec(said)?.[1];
const use = (link = '') => game.signIn.useLink(link, false, new Date(game.clock.now));

test('gives a link that signs one device in as a new player, or as one there already', async () => {
  const first = await invite(['Fern', '--new']);
  expect(first.code).toBe(0);
  const fern = game.saves.playerNamed('Fern');
  expect(fern).toBeDefined();
  expect(use(linkIn(first.said))?.player).toBe(fern);
  expect(use(linkIn(first.said))).toBeUndefined();
  expect(use(linkIn((await invite(['fern'])).said))?.player).toBe(fern);
});

test('a slip of the keyboard does not make a new player', async () => {
  game.saves.addPlayer('Fern');
  const { said, code } = await invite(['Fren']);
  expect(code).toBe(1);
  expect(said).toContain('Nobody is called Fren');
  expect(game.saves.playerNamed('Fren')).toBeUndefined();
});

test.each([
  ['a nickname that is taken', ['Fern', '--new'], 'Another player has that nickname'],
  ['a nickname that is far too long', ['F'.repeat(50), '--new'], '1 to 20 letters'],
  ['no nickname', [], 'pnpm invite'],
  ['a paused player', ['Moss'], 'paused'],
])('says what is wrong with %s, and gives no link', async (_, args, problem) => {
  game.saves.addPlayer('Fern');
  game.signIn.pause(game.saves.addPlayer('Moss'));
  const { said, code } = await invite(args);
  expect(code).toBe(1);
  expect(said).toContain(problem);
  expect(said).not.toContain('sign-in#');
});

test('without a server says to start it', async () => {
  const empty = await mkdtemp(join(tmpdir(), 'terrain-'));
  const { said, code } = await invite(['Fern'], empty);
  await rm(empty, { recursive: true });
  expect(code).toBe(1);
  expect(said).toContain('server is not running');
});

test('only this user of the computer can ask for links', async () => {
  await chmod(game.folder, 0o755);
  const { mode } = await stat(join(game.folder, 'commands.sock'));
  expect(mode & 0o777).toBe(0o600);
});

test('a file left behind by a crash does not stop the next server', async () => {
  // Listening again without closing first is what a server does after it was killed.
  const again = await listenForCommands(game.folder, {
    saves: game.saves,
    signIn: game.signIn,
    now: () => game.clock.now,
    address: 'http://127.0.0.1:3000',
    administratorLink: () => 'not for players',
  });
  expect((await invite(['Fern', '--new'])).code).toBe(0);
  await again();
});

/** Sends exactly this to the running server, as another program of this user could. */
const sendRaw = (text: string) =>
  new Promise<string>((answered, failed) => {
    const socketPath = join(game.folder, 'commands.sock');
    const asking = request({ socketPath, method: 'POST' }, async (response) => {
      let answer = '';
      for await (const chunk of response) answer += chunk;
      answered(answer);
    });
    asking.on('error', failed);
    asking.end(text);
  });

test.each(['', '{', '{}', 'null', '7', '{"nickname":5,"isNew":true}', '{"nickname":"Fern"}'])(
  'an unexpected command, %s, is refused and the server goes on',
  async (text) => {
    expect(JSON.parse(await sendRaw(text))).toEqual({ problem: expect.any(String) });
    expect((await invite(['Fern', '--new'])).code).toBe(0);
  },
);

test('when the saved game cannot be written, the command says so and the server goes on', async () => {
  const complaints = vi.spyOn(console, 'error').mockImplementation(() => {});
  game.loseFiles();
  for (let i = 0; i < 2; i++) {
    const { said, code } = await invite(['Fern', '--new']);
    expect(code).toBe(1);
    expect(said).toContain('did not work');
  }
  expect(complaints).toHaveBeenCalled();
  complaints.mockRestore();
});
