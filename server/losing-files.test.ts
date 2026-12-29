import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { WebSocket } from 'ws';
import { openWorld } from './sockets.ts';
import { ask, type Game, startGame } from './testing/game-server.ts';

// A full or failing disk must not let one player's request end the game for everyone.

let game: Game;
let origin: string;
let complaints: unknown[];

beforeEach(async () => {
  complaints = [];
  vi.spyOn(console, 'error').mockImplementation((...complaint) => complaints.push(...complaint));
  game = await startGame();
  openWorld(game.server, {
    mostPlayers: 12,
    friendsBehindSeconds: 0.1,
    sky: { dayLightSeconds: 100, nightSeconds: 50 },
    ticksPerSecond: 30,
    mostTicksToCatchUp: 10,
    stepsKeptWaiting: 4,
    waitsLessAfterSeconds: 2,
    paceOf: () => ({ walkMetresPerSecond: 2, runMetresPerSecond: 6 }),
    silentAfterSeconds: 10,
    saveEverySeconds: 10,
    ...game,
  });
  await game.listen();
  origin = `http://127.0.0.1:${(game.server.address() as AddressInfo).port}`;
});
afterEach(async () => {
  await game.close();
  vi.restoreAllMocks();
});

test('opening the game or using a link fails, says so in the terminal, and the server goes on', async () => {
  const { player, cookie } = game.newPlayer('Fern');
  const link = game.signIn.makeLink(player, 'phone', new Date(game.clock.now));
  game.loseFiles();
  for (let i = 0; i < 2; i++) {
    expect((await ask(game.server, '/', { headers: { cookie } })).status).toBe(500);
    const using = { method: 'POST', headers: { origin }, body: JSON.stringify({ link }) };
    expect((await ask(game.server, '/sign-in', using)).status).toBe(500);
  }
  // The same trouble is not reported over and over.
  expect(complaints.filter((complaint) => complaint instanceof Error)).toHaveLength(1);
  expect(complaints.join()).not.toContain(link);
  expect(complaints.join()).not.toContain(cookie);
});

test('joining the world fails, and the server goes on', async () => {
  const { cookie } = game.newPlayer('Fern');
  game.loseFiles();
  for (let i = 0; i < 2; i++) {
    const socket = new WebSocket(`${origin.replace('http', 'ws')}/world`, {
      origin,
      headers: { cookie },
    });
    const status = await new Promise((answered) => {
      socket.on('unexpected-response', (_, response) => answered(response.statusCode));
      socket.on('error', () => answered('cut off'));
      socket.on('open', () => answered('let in'));
    });
    expect(status).toBe(500);
  }
});
