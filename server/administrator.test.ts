import { once } from 'node:events';
import { request } from 'node:http';
import { type AddressInfo, createConnection } from 'node:net';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { type Administrator, createAdministrator } from './administrator.ts';
import { ask, type Game, startGame } from './testing/game-server.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

let game: Game;
let administrator: Administrator;
let address: string;

beforeEach(async () => {
  game = await startGame();
  administrator = createAdministrator({
    saves: game.saves,
    signIn: game.signIn,
    now: () => game.clock.now,
    gameAddress: 'http://127.0.0.1:3000',
    slowestRequestSeconds: 0.5,
  });
  await new Promise<void>((ready) => administrator.server.listen(0, '127.0.0.1', ready));
  address = `127.0.0.1:${(administrator.server.address() as AddressInfo).port}`;
});
afterEach(async () => {
  administrator.server.closeAllConnections();
  await new Promise((closed) => administrator.server.close(closed));
  await game.listen();
  await game.close();
});

/** Does something on the page, as the page itself would unless these headers say otherwise. */
async function press(
  action: string,
  secret: string,
  body: object = {},
  headers: Record<string, string> = {},
) {
  const { status, text } = await ask(administrator.server, `/${action}`, {
    method: 'POST',
    headers: { origin: `http://${address}`, authorization: `Bearer ${secret}`, ...headers },
    body: JSON.stringify(body),
  });
  return { status, answer: status === 200 ? JSON.parse(text) : undefined, text };
}
const enter = async (link = administrator.makeLink()): Promise<string | undefined> =>
  (await press('enter', '', { link })).answer?.secret;
const signedIn = async () => (await enter()) ?? '';
const list = async (secret: string) => (await press('list', secret)).answer;
const statusOf = async (secret: string) => (await press('list', secret)).status;

const EVERYTHING = [
  'list',
  'add',
  'link',
  'pause',
  'resume',
  'delete',
  'remove',
  'seen',
  'leave',
] as const;

describe('someone who is not the administrator', () => {
  test.each(EVERYTHING)('cannot %s', async (action) => {
    const { player, cookie } = game.newPlayer('Fern');
    const [device] = game.signIn.devices();
    const asked = { player, nickname: 'Fern', device: device?.id };
    const answers = [
      await press(action, '', asked),
      await press(action, 'made-up', asked),
      // A player's own device is no administrator, wherever its secret is put.
      await press(action, cookie.split('=')[1] ?? '', asked, { cookie }),
    ];
    for (const { status, text } of answers) {
      expect(status).toBe(401);
      expect(text).not.toContain('Fern');
    }
    expect(game.saves.nicknameOf(player)).toBe('Fern');
    expect(game.signIn.devices()).toHaveLength(1);
    expect(game.signIn.mayStay({ id: device?.id ?? '', player })).toBe(true);
  });

  test('sees the same page whatever they open, with nothing about anyone in it', async () => {
    game.newPlayer('Fern');
    const pages = [];
    for (const path of ['/', '/list', '/players', '/../data/terrain.db', '/%'])
      pages.push((await ask(administrator.server, path)).text);
    expect(new Set(pages).size).toBe(1);
    expect(pages[0]).toContain('pnpm admin');
    expect(pages[0]).not.toContain('Fern');
  });

  test('gets nowhere with a link that was used, is too old, was replaced or is for a player', async () => {
    const used = administrator.makeLink();
    await enter(used);
    expect(await enter(used)).toBeUndefined();
    const replaced = administrator.makeLink();
    const old = administrator.makeLink();
    expect(await enter(replaced)).toBeUndefined();
    game.clock.now += 10 * MINUTE + 1;
    expect(await enter(old)).toBeUndefined();
    const fern = game.saves.addPlayer('Fern');
    expect(await enter(game.signIn.makeLink(fern, '', new Date(game.clock.now)))).toBeUndefined();
    expect(await enter('')).toBeUndefined();
  });

  test("cannot sign in to the game with the administrator's link", () => {
    game.newPlayer('Fern');
    const link = administrator.makeLink();
    expect(game.signIn.useLink(link, false, new Date(game.clock.now))).toBeUndefined();
  });
});

test.each([
  ['another website', { origin: 'https://example.com' }],
  ['another port on this Mac', { origin: 'http://127.0.0.1:3000' }],
  ['a page that hides where it is from', { origin: 'null' }],
  ['a program that asks for another name', { host: 'example.com' }],
  [
    'a website that points its own name here',
    { host: 'example.com', origin: 'http://example.com' },
  ],
  [
    'a proxy that passes on its own name',
    { host: 'terrain.example', origin: 'https://terrain.example' },
  ],
])('nothing can be done from %s, even with the right secret', async (_, headers) => {
  const secret = await signedIn();
  expect((await press('list', secret, {}, headers)).status).toBe(401);
  expect((await press('add', secret, { nickname: 'Fern' }, headers)).status).toBe(401);
  expect(game.saves.playerNamed('Fern')).toBeUndefined();
  const link = administrator.makeLink();
  expect((await press('enter', '', { link }, headers)).status).toBe(401);
  // Trying from there does not use up the link either.
  expect(await enter(link)).toBeDefined();
});

describe('the administrator is signed out', () => {
  test('after 15 minutes of doing nothing, even while the page keeps itself up to date', async () => {
    const secret = await signedIn();
    for (let minutes = 0; minutes < 15; minutes++) {
      game.clock.now += MINUTE;
      expect(await statusOf(secret)).toBe(200);
    }
    game.clock.now += 1;
    expect(await statusOf(secret)).toBe(401);
  });

  test('later while they are busy, but always after 4 hours', async () => {
    const secret = await signedIn();
    const fern = game.saves.addPlayer('Fern');
    for (let minutes = 0; minutes < 4 * 60; minutes += 10) {
      expect((await press('pause', secret, { player: fern })).status).toBe(200);
      game.clock.now += 10 * MINUTE;
    }
    game.clock.now += 1;
    expect((await press('resume', secret, { player: fern })).status).toBe(401);
  });

  test('when they press Sign out, or sign in somewhere else', async () => {
    const first = await signedIn();
    await press('leave', first);
    expect(await statusOf(first)).toBe(401);
    const second = await signedIn();
    const third = await signedIn();
    expect(await statusOf(second)).toBe(401);
    expect(await statusOf(third)).toBe(200);
  });
});

test('something begun before signing out does nothing when it arrives after', async () => {
  const secret = await signedIn();
  const { port } = administrator.server.address() as AddressInfo;
  const slow = request({
    port,
    host: '127.0.0.1',
    path: '/add',
    method: 'POST',
    headers: { origin: `http://${address}`, authorization: `Bearer ${secret}` },
  });
  const answered = new Promise<number | undefined>((done) =>
    slow.on('response', (response) => done(response.resume().statusCode)),
  );
  slow.write('{"nickname":');
  // Until the server has seen the first half.
  await once(administrator.server, 'request');
  await press('leave', secret);
  slow.end('"Fern"}');
  expect(await answered).toBe(401);
  expect(game.saves.playerNamed('Fern')).toBeUndefined();
});

describe('the administrator', () => {
  test('adds a player and gets a link and a QR code for one device', async () => {
    const secret = await signedIn();
    const { answer } = await press('add', secret, { nickname: 'Fern' });
    const { player } = answer;
    const { link, code } = (await press('link', secret, { player, label: 'tablet' })).answer;
    expect(link).toMatch(/^http:\/\/127\.0\.0\.1:3000\/sign-in#[\w-]{43}$/);
    expect(code.length).toBeGreaterThan(20);
    for (const row of code) expect(row).toHaveLength(code.length);
    expect(code.join('')).toMatch(/^[01]+$/);

    const used = game.signIn.useLink(link.split('#')[1], false, new Date(game.clock.now));
    expect(used?.player).toBe(player);
    const at = game.clock.now;
    expect(await list(secret)).toEqual({
      players: [
        {
          id: player,
          nickname: 'Fern',
          paused: false,
          devices: [
            { id: expect.any(String), label: 'tablet', added: at, lastUsed: at, isNew: true },
          ],
        },
      ],
    });
  });

  test('is told why a nickname is no good', async () => {
    const secret = await signedIn();
    await press('add', secret, { nickname: 'Fern' });
    expect((await press('add', secret, { nickname: 'fern' })).answer).toEqual({
      problem: 'Another player has that nickname.',
    });
  });

  test('sees a device as new until they say they have seen it', async () => {
    const secret = await signedIn();
    game.newPlayer('Fern');
    const isNew = async () => (await list(secret)).players[0].devices[0].isNew;
    expect(await isNew()).toBe(true);
    const [device] = game.signIn.devices();
    await press('seen', secret, { device: device?.id });
    expect(await isNew()).toBe(false);
  });

  test('pauses a player and lets them go on again', async () => {
    const secret = await signedIn();
    const { player } = game.newPlayer('Fern');
    const [device] = game.signIn.devices();
    const known = { id: device?.id ?? '', player };
    await press('pause', secret, { player });
    expect((await list(secret)).players[0].paused).toBe(true);
    expect(game.signIn.mayStay(known)).toBe(false);
    expect((await press('link', secret, { player, label: '' })).answer.problem).toMatch(/paused/);
    await press('resume', secret, { player });
    expect((await list(secret)).players[0].paused).toBe(false);
    expect(game.signIn.mayStay(known)).toBe(true);
  });

  test('removes one device and leaves the others', async () => {
    const secret = await signedIn();
    game.newPlayer('Fern');
    game.clock.now += HOUR / 60;
    game.newPlayer('Moss');
    const [ferns, moss] = game.signIn.devices();
    await press('remove', secret, { device: ferns?.id });
    expect(game.signIn.devices()).toEqual([moss]);
  });

  test('deletes a player only by typing their nickname', async () => {
    const secret = await signedIn();
    const { player } = game.newPlayer('Fern');
    game.newPlayer('Moss');
    for (const nickname of ['', 'Moss', 'Fer', undefined])
      expect((await press('delete', secret, { player, nickname })).answer).toEqual({
        problem: 'That is not the nickname of this player. Nothing was deleted.',
      });
    expect(game.saves.nicknameOf(player)).toBe('Fern');
    expect((await press('delete', secret, { player, nickname: 'Fern' })).answer).toEqual({
      damaged: [],
      unfinished: [],
    });
    const { players } = await list(secret);
    expect(players.map((left: { nickname: string }) => left.nickname)).toEqual(['Moss']);
  });
});

test.each(['pause', 'resume', 'remove', 'seen', 'delete', 'link', 'add', 'list'])(
  'when %s cannot be stored or read, the administrator is told that it failed',
  async (action) => {
    const complaints = vi.spyOn(console, 'error').mockImplementation(() => {});
    const secret = await signedIn();
    const { player } = game.newPlayer('Fern');
    const [device] = game.signIn.devices();
    game.loseFiles();
    const asked = { player, nickname: 'Fern', label: '', device: device?.id };
    for (let i = 0; i < 2; i++) {
      const { status, answer } = await press(action, secret, asked);
      expect(status).toBe(200);
      expect(answer).toEqual({ problem: expect.stringMatching(/^That failed/) });
    }
    expect(complaints).toHaveBeenCalled();
    complaints.mockRestore();
  },
);

test('a deletion that stops halfway says that the player is out, and how to finish', async () => {
  const complaints = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { player } = game.newPlayer('Fern');
  const [device] = game.signIn.devices();
  const broken = vi.spyOn(game.saves, 'erase').mockImplementation(() => {
    throw new Error('database or disk is full');
  });
  const { answer } = await press('delete', await signedIn(), { player, nickname: 'Fern' });
  expect(answer.problem).toMatch(/^That failed halfway.*can no longer play.*start.* again/);
  expect(game.signIn.mayStay({ id: device?.id ?? '', player })).toBe(false);
  broken.mockRestore();
  complaints.mockRestore();
});

test('nonsense from the page is refused without stopping the server', async () => {
  const secret = await signedIn();
  const headers = { origin: `http://${address}`, authorization: `Bearer ${secret}` };
  const send = (path: string, body: string) =>
    ask(administrator.server, path, { method: 'POST', headers, body });
  const tooLong = JSON.stringify({ player: 'x'.repeat(5000), device: '', label: '', nickname: '' });
  for (const body of [tooLong, '', '{', 'null', '[]', '7', '{"player":7}', `"${'x'.repeat(5000)}"`])
    for (const action of ['pause', 'link', 'delete', 'add', 'remove'])
      expect((await send(`/${action}`, body)).status, `${action} ${body.slice(0, 9)}`).toBe(400);
  expect((await send('/constructor', '{}')).status).toBe(400);
  expect((await press('pause', secret, { player: 'nobody' })).answer.problem).toMatch(/exist/);
  expect(await list(secret)).toEqual({ players: [] });
});

test('a request that never ends is cut off', async () => {
  const { port } = administrator.server.address() as AddressInfo;
  const slow = createConnection({ port, host: '127.0.0.1' });
  slow.on('error', () => {});
  slow.write('POST /list HTTP/1.1\r\nX: ');
  const sending = setInterval(() => slow.write('x'), 50);
  const began = performance.now();
  await new Promise((closed) => slow.on('close', closed));
  clearInterval(sending);
  expect(performance.now() - began).toBeLessThan(2500);
});
