import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import { type AddressInfo, connect, createServer, type Socket } from 'node:net';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { ask, type Game, startGame } from './testing/game-server.ts';

// Everything here comes from this computer, but Linux and macOS disagree about its other addresses, so the number of
// strangers in all is tested through one address too.

let game: Game;
let host: string;
const open: Socket[] = [];

async function start(limits: object) {
  game = await startGame({ limits });
  await game.listen();
  host = `127.0.0.1:${(game.server.address() as AddressInfo).port}`;
}
afterEach(async () => {
  for (const socket of open.splice(0)) socket.destroy();
  await game.close();
});

/** Connects and sends only this, which may be nothing or half a request. */
async function connectWith(
  text = '',
  port = (game.server.address() as AddressInfo).port,
  address = '127.0.0.1',
) {
  const socket = connect(port, address);
  open.push(socket);
  let received = '';
  let gone = false;
  socket.on('data', (data) => {
    received += data;
  });
  socket.on('error', () => {});
  const closed = new Promise<void>((done) =>
    socket.on('close', () => {
      gone = true;
      done();
    }),
  );
  await new Promise((ready) => socket.on('connect', ready));
  if (text) socket.write(text);
  return { socket, closed, isGone: () => gone, received: () => received };
}
const many = (count: number, text?: string) =>
  Promise.all(Array.from({ length: count }, () => connectWith(text)));
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

describe('strangers who hold connections open', () => {
  test.each([
    ['say nothing', ''],
    ['stop halfway through a request', 'GET / HTTP/1.1\r\nHost: '],
    ['never finish using a link', 'POST /sign-in HTTP/1.1\r\nContent-Length: 500\r\n\r\n{'],
  ])('and %s do not keep a player out', async (_, text) => {
    await start({ mostConnectionsEach: 5 });
    const { cookie } = game.newPlayer('Fern');
    const strangers = await many(60, text);
    expect((await ask(game.server, '/', { headers: { cookie } })).status).toBe(200);
    await wait(50);
    expect(strangers.filter(({ isGone }) => !isGone()).length).toBeLessThanOrEqual(5);
  });

  test('are limited in all, not only for each address', async () => {
    await start({ mostVisitors: 5, mostConnectionsEach: 100 });
    const { cookie } = game.newPlayer('Fern');
    const strangers = await many(60);
    expect((await ask(game.server, '/', { headers: { cookie } })).status).toBe(200);
    await wait(50);
    expect(strangers.filter(({ isGone }) => !isGone()).length).toBeLessThanOrEqual(5);
  });

  test('cannot get around the limit by claiming to be passed on from elsewhere', async () => {
    await start({ mostConnectionsEach: 5 });
    const strangers = await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        connectWith(
          `GET / HTTP/1.1\r\nX-Forwarded-For: 10.0.0.${i}\r\nForwarded: for=10.0.0.${i}\r\n`,
        ),
      ),
    );
    await wait(50);
    expect(strangers.filter(({ isGone }) => !isGone()).length).toBeLessThanOrEqual(5);
  });
});

test.each([
  ['before', 0],
  ['during', 60],
])(
  'a flood from one address does not push out someone who connects from another %s it',
  async (_, already) => {
    await start({ mostVisitors: 10 });
    const { cookie } = game.newPlayer('Fern');
    // A way in through this computer's other address.
    const other = createServer((socket) => game.server.emit('connection', socket));
    await new Promise<void>((ready) => other.listen(0, '::1', ready));
    await many(already);
    const known = once(game.server, 'connection');
    const player = await connectWith('', (other.address() as AddressInfo).port, '::1');
    await known;
    await many(60);
    player.socket.write(`GET /sky HTTP/1.1\r\nHost: ${host}\r\nCookie: ${cookie}\r\n\r\n`);
    await expect.poll(player.received).toContain('200 OK');
    other.close();
  },
);

test('a player who is connected stays connected, however many strangers come', async () => {
  await start({ mostConnectionsEach: 5, mostVisitors: 10 });
  const { cookie } = game.newPlayer('Fern');
  const request = `GET /sky HTTP/1.1\r\nHost: ${host}\r\nCookie: ${cookie}\r\n\r\n`;
  const player = await connectWith(request);
  await expect.poll(player.received).toContain('200 OK');
  await many(60);
  player.socket.write(request);
  await expect.poll(() => player.received().split('200 OK').length - 1).toBe(2);
  expect(player.isGone()).toBe(false);
});

test('one signed-in device cannot open connections without end, and hurts only itself', async () => {
  await start({ mostConnectionsEach: 5 });
  const { cookie } = game.newPlayer('Fern');
  const other = game.newPlayer('Moss');
  const greedy = await many(30, `GET /sky HTTP/1.1\r\nHost: ${host}\r\nCookie: ${cookie}\r\n\r\n`);
  const answer = await ask(game.server, '/', { headers: { cookie: other.cookie } });
  expect(answer.status).toBe(200);
  await wait(50);
  expect(greedy.filter(({ isGone }) => !isGone()).length).toBeLessThanOrEqual(5);
});

describe('something too slow is cut off on time', () => {
  beforeEach(() => start({ slowestRequestSeconds: 0.5 }));

  /** Sends a little every now and then, so that the connection never looks idle. */
  function trickle(socket: Socket) {
    const sending = setInterval(() => socket.write('x'), 50);
    socket.on('close', () => clearInterval(sending));
  }

  test.each([
    ['a stranger who says nothing', '', false],
    ['a stranger who sends headers forever', 'GET / HTTP/1.1\r\nX: ', true],
    [
      'a stranger who sends a link forever',
      'POST /sign-in HTTP/1.1\r\nContent-Length: 999\r\n\r\n',
      true,
    ],
  ])('%s', async (_, text, keepsSending) => {
    const began = performance.now();
    const { socket, closed } = await connectWith(text);
    if (keepsSending) trickle(socket);
    await closed;
    expect(performance.now() - began).toBeLessThan(1500);
  });

  test('a signed-in device that sends headers forever', async () => {
    const { cookie } = game.newPlayer('Fern');
    const player = await connectWith(
      `GET /sky HTTP/1.1\r\nHost: ${host}\r\nCookie: ${cookie}\r\n\r\n`,
    );
    await expect.poll(player.received).toContain('200 OK');
    const began = performance.now();
    player.socket.write('GET /sky HTTP/1.1\r\nX: ');
    trickle(player.socket);
    await player.closed;
    expect(performance.now() - began).toBeLessThan(2500);
  });

  test('a signed-in device that asks for something big and does not take it in', async () => {
    const { cookie } = game.newPlayer('Fern');
    await writeFile(join(game.clientFolder, 'big.js'), Buffer.alloc(30_000_000));
    const player = await connectWith();
    const asked = once(game.server, 'request');
    player.socket.pause();
    player.socket.write(`GET /big.js HTTP/1.1\r\nHost: ${host}\r\nCookie: ${cookie}\r\n\r\n`);
    const connected = () =>
      new Promise<number>((counted) => game.server.getConnections((_, count) => counted(count)));
    await asked;
    expect(await connected()).toBe(1);
    await expect.poll(connected, { timeout: 2500 }).toBe(0);
  });
});
