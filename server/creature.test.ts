import { once } from 'node:events';
import { type IncomingMessage, request } from 'node:http';
import { type AddressInfo, connect } from 'node:net';
import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { change, tuning } from '@terrain/shared/testing/bodies.ts';
import { strider } from '@terrain/shared/testing/examples.ts';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { type Asked, ask, type Game, startGame } from './testing/game-server.ts';

let game: Game;
let fern: { player: string; cookie: string };

async function open(growthBudget = tuning.growth.budget) {
  const allowance = { ...tuning, growth: { ...tuning.growth, budget: growthBudget } };
  game = await startGame({ allowance });
  await game.listen();
  fern = game.newPlayer('Fern');
}
beforeEach(() => open());
afterEach(() => game.close());

const ourPage = () => `http://127.0.0.1:${(game.server.address() as AddressInfo).port}`;
const send = (body: string, { headers, ...rest }: Asked = {}) =>
  ask(game.server, '/creature', {
    method: 'PUT',
    headers: { cookie: fern.cookie, origin: ourPage(), ...headers },
    body,
    ...rest,
  });
const save = (design: Design, asked?: Asked) => send(JSON.stringify(design), asked);
const look = async (cookie = fern.cookie) =>
  JSON.parse((await ask(game.server, '/creature', { headers: { cookie } })).text);
const giant = change(starter, (d) => {
  for (const segment of d.spine) Object.assign(segment, { length: 500, width: 700 });
});

test('a player saves a creature and gets it back, and nobody else does', async () => {
  const moss = game.newPlayer('Moss');
  expect((await look()).saved).toBeNull();
  expect((await save(strider)).status).toBe(200);
  expect((await look()).saved).toEqual(strider);
  expect((await look(moss.cookie)).saved).toBeNull();
});

test('a device is told the numbers that decide what may be made here, and no others', async () => {
  const { allowance } = await look();
  expect(allowance).toEqual({ body: tuning.body, growth: tuning.growth, organs: tuning.organs });
});

test('a device can tell which player it is for, but is never told their id', async () => {
  const moss = game.newPlayer('Moss');
  const { whose } = await look();
  expect(whose).toMatch(/^[\w-]{16,}$/);
  await save(strider);
  expect((await look()).whose).toBe(whose);
  expect((await look(moss.cookie)).whose).not.toBe(whose);
  expect(JSON.stringify(await look())).not.toContain(fern.player);
});

describe('a design is refused, and the creature stays as it was,', () => {
  beforeEach(async () => {
    await save(strider);
  });
  afterEach(async () => {
    expect((await look()).saved).toEqual(strider);
  });

  test('when it takes too much growth', async () => {
    expect((await save(giant)).status).toBe(422);
  });

  test('when its chest has no room for its organs', async () => {
    const stuffed = change(starter, (d) => {
      Object.assign(d.organs, { heart: 70, lungs: 70, stomach: 70 });
    });
    expect((await save(stuffed)).status).toBe(422);
  });

  test.each([
    ['nothing', ''],
    ['junk', '{'],
    ['nothing at all, in JSON', 'null'],
    ['a list', '[]'],
    ['no design', '{"version":1}'],
    ['a segment of no length', JSON.stringify(starter).replace('"length":110', '"length":0')],
    ['something unknown in it', JSON.stringify({ ...starter, player: 'someone' })],
  ])('when it is %s', async (_, body) => {
    expect((await send(body)).status).toBe(422);
  });

  test('when the message is far too long, even with a good design in it', async () => {
    // The server may hang up before it has heard everything, which is a refusal too.
    const status = await send(JSON.stringify(starter) + ' '.repeat(100_000)).then(
      (answer) => answer.status,
      () => 'hung up',
    );
    expect(status).not.toBe(200);
  });

  test('when it is far too long, and whatever is asked next on the same connection is answered', async () => {
    const { port } = game.server.address() as AddressInfo;
    const usual = `Host: 127.0.0.1:${port}\r\nCookie: ${fern.cookie}\r\nOrigin: ${ourPage()}\r\n`;
    const long = JSON.stringify(starter) + ' '.repeat(1_000_000);
    const socket = connect(port, '127.0.0.1');
    socket.write(`PUT /creature HTTP/1.1\r\n${usual}Content-Length: ${long.length}\r\n\r\n${long}`);
    socket.write(`GET /creature HTTP/1.1\r\n${usual}Connection: close\r\n\r\n`);
    let heard = '';
    socket.on('data', (data) => {
      heard += data;
    });
    // A connection that is cut off is heard as what came before.
    socket.on('error', () => {});
    await once(socket, 'close');
    expect(heard.match(/HTTP\/1.1 \d+/g)).toEqual(['HTTP/1.1 422', 'HTTP/1.1 200']);
  });

  test('when another website sent it, or nobody knows who did', async () => {
    expect((await save(starter, { headers: { origin: 'https://example.com' } })).status).toBe(403);
    const { cookie } = fern;
    const body = JSON.stringify(starter);
    const answer = await ask(game.server, '/creature', {
      method: 'PUT',
      headers: { cookie },
      body,
    });
    expect(answer.status).toBe(403);
  });

  test('when a stranger sent it', async () => {
    expect((await save(starter, { headers: { cookie: '' } })).status).toBe(401);
  });

  test('when its device was paused while the message was still on its way', async () => {
    const body = JSON.stringify(starter);
    const sent = request(`${ourPage()}/creature`, {
      method: 'PUT',
      headers: { cookie: fern.cookie, origin: ourPage(), 'content-length': body.length },
    });
    const answered = once(sent, 'response');
    const arrived = once(game.server, 'request');
    sent.write(body.slice(0, 100));
    await arrived;
    game.signIn.pause(fern.player);
    sent.end(body.slice(100));
    const [answer] = (await answered) as [IncomingMessage];
    answer.resume();
    expect(answer.statusCode).toBe(401);
    game.signIn.resume(fern.player);
  });

  test('when it is sent any other way', async () => {
    expect((await save(starter, { method: 'POST' })).status).toBe(405);
  });
});

test('a creature lives on as it is after the numbers changed, and only its next design has to fit', async () => {
  await game.close();
  await open(40);
  game.saves.saveCreature(fern.player, starter);
  expect((await look()).saved).toEqual(starter);
  // Pressing the button without changing anything.
  expect((await save(starter)).status).toBe(200);
  const painted = change(starter, (d) => {
    d.color.base = '#3f7fd6';
  });
  expect((await save(painted)).status).toBe(422);
  expect((await look()).saved).toEqual(starter);
});

test('a stranger who sends without end is cut off early', async () => {
  const { port } = game.server.address() as AddressInfo;
  const socket = connect(port, '127.0.0.1');
  socket.on('error', () => {});
  const closed = new Promise((done) => socket.once('close', done));
  socket.write(
    `POST /sign-in HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nOrigin: ${ourPage()}\r\nContent-Length: 1000000000000\r\n\r\n`,
  );
  const megabyte = Buffer.alloc(1_000_000, ' ');
  let megabytes = 0;
  // Far more than the server and the connection hold between them.
  while (!socket.destroyed && megabytes < 100) {
    if (!socket.write(megabyte))
      await Promise.race([new Promise((done) => socket.once('drain', done)), closed]);
    megabytes += 1;
  }
  const wasCutOff = socket.destroyed;
  socket.destroy();
  await closed;
  expect(wasCutOff).toBe(true);
});
