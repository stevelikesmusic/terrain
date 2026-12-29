import type { AddressInfo } from 'node:net';
import { afterEach, expect, test } from 'vitest';
import { ask, type Game, startGame } from './testing/game-server.ts';

let game: Game;
afterEach(() => game.close());

async function start(limits: object) {
  game = await startGame({ limits });
  await game.listen();
}
async function statusOf(link: string) {
  const origin = `http://127.0.0.1:${(game.server.address() as AddressInfo).port}`;
  const body = JSON.stringify({ link });
  return (await ask(game.server, '/sign-in', { method: 'POST', headers: { origin }, body })).status;
}
const goodLink = () =>
  game.signIn.makeLink(
    game.saves.playerNamed('Fern') ?? game.saves.addPlayer('Fern'),
    '',
    new Date(game.clock.now),
  );

test.each([
  ['one address', { wrongLinksEach: 3 }],
  ['everyone together', { wrongLinksInAll: 3 }],
])('too many wrong links from %s in a minute get no more help', async (_, limits) => {
  await start(limits);
  const statuses = [];
  for (let i = 0; i < 5; i++) statuses.push(await statusOf(`wrong ${i}`));
  expect(statuses).toEqual([401, 401, 401, 429, 429]);
  // Someone with a real link is let in all the same.
  expect(await statusOf(goodLink())).toBe(200);
  game.clock.now += 60_001;
  expect(await statusOf('wrong')).toBe(401);
});

test('links that work do not count', async () => {
  await start({ wrongLinksEach: 1 });
  for (let i = 0; i < 4; i++) expect(await statusOf(goodLink())).toBe(200);
  expect(await statusOf('wrong')).toBe(401);
});
