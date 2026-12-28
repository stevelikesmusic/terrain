import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { ServerMessage, WorldMessage } from '@terrain/shared/protocol/messages.ts';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { type ClientOptions, WebSocket } from 'ws';
import { openWorld } from './sockets.ts';

let server: Server;
let host: string;
const devices: WebSocket[] = [];

beforeEach(async () => {
  server = createServer();
  openWorld(server, {
    ticksPerSecond: 100,
    mostTicksToCatchUp: 10,
    pace: { walkMetresPerSecond: 2, runMetresPerSecond: 6 },
    silentAfterSeconds: 0.3,
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  host = `127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  for (const socket of devices.splice(0)) socket.terminate();
  await new Promise((closed) => server.close(closed));
});

/** Opens a socket the way a browser showing the game would. */
function connect(options: ClientOptions = {}, path = '/world') {
  const socket = new WebSocket(`ws://${host}${path}`, { origin: `http://${host}`, ...options });
  devices.push(socket);
  const messages: ServerMessage[] = [];
  const waiting = new Set<() => void>();
  let state: 'open' | 'closed' | 'refused' = 'open';
  const wake = () => {
    for (const check of waiting) check();
  };
  socket.on('message', (data) => {
    messages.push(JSON.parse(String(data)));
    wake();
  });
  socket.on('error', () => {
    state = 'refused';
    wake();
  });
  socket.on('close', () => {
    if (state === 'open') state = 'closed';
    wake();
  });
  /** Waits for something to become true, checking whenever anything arrives. The test times out if it never does. */
  const until = <T>(look: () => T | undefined | false) =>
    new Promise<T>((found) => {
      const check = () => {
        const seen = look();
        if (!seen) return;
        waiting.delete(check);
        found(seen);
      };
      waiting.add(check);
      check();
    });
  const latest = () => messages.findLast((m): m is WorldMessage => m.type === 'world');
  return { socket, messages, until, latest, state: () => state };
}

/** Joins the world and waits until in it. */
async function join(options?: ClientOptions) {
  const device = connect(options);
  const welcome = await device.until(() => device.messages[0]);
  if (welcome.type !== 'welcome') throw new Error('The first message was not a welcome');
  const sees = (id: number) => device.latest()?.players.find((player) => player.id === id);
  await device.until(() => sees(welcome.you));
  return { ...device, you: welcome.you, sees };
}

const walkForward = JSON.stringify({
  type: 'steps',
  steps: [{ number: 1, x: 0, z: 1, run: false }],
});

test('two devices see each other, and each sees the other move', async () => {
  const one = await join();
  const two = await join();
  await one.until(() => one.sees(two.you));
  const start = two.sees(one.you)?.z ?? Number.NaN;
  one.socket.send(walkForward);
  const moved = await two.until(() => {
    const place = two.sees(one.you);
    return place && place.z !== start && place;
  });
  expect(moved.z).toBeCloseTo(start + 0.02);
});

test('a device that disconnects disappears for the others', async () => {
  const one = await join();
  const two = await join();
  await one.until(() => one.sees(two.you));
  two.socket.close();
  await one.until(() => !one.sees(two.you));
  expect(one.state()).toBe('open');
});

test('a device that goes silent without disconnecting is taken out', async () => {
  const one = await join();
  const asleep = await join({ autoPong: false });
  await one.until(() => one.sees(asleep.you));
  await one.until(() => !one.sees(asleep.you));
  expect(one.state()).toBe('open');
});

test.each([
  ['junk', 'junk'],
  ['a message far too big', 'x'.repeat(100_000)],
])('%s disconnects the device that sent it and nobody else', async (_, message) => {
  const good = await join();
  const bad = await join();
  bad.socket.send(message);
  await bad.until(() => bad.state() !== 'open');
  await good.until(() => !good.sees(bad.you));
  expect(good.state()).toBe('open');
});

test.each<[string, ClientOptions, string]>([
  ['a page from another website', { origin: 'https://example.com' }, '/world'],
  ['a page from another port on this computer', { origin: 'http://127.0.0.1:1' }, '/world'],
  ['a program that does not say where it is from', { origin: undefined }, '/world'],
  ['any other address', {}, '/other'],
])('%s cannot connect', async (_, options, path) => {
  const device = connect(options, path);
  await device.until(() => device.state() === 'refused');
  expect(device.messages).toEqual([]);
});

test('the world keeps real time even when the computer is briefly busy', async () => {
  const device = await join();
  const from = device.latest()?.tick ?? 0;
  const startedAt = performance.now();
  while (performance.now() - startedAt < 200); // Nothing else can run meanwhile.
  await new Promise((later) => setTimeout(later, 200));
  const seconds = (performance.now() - startedAt) / 1000;
  const ticks = (device.latest()?.tick ?? 0) - from;
  expect(ticks / seconds).toBeGreaterThan(85);
  expect(ticks / seconds).toBeLessThan(115);
});
