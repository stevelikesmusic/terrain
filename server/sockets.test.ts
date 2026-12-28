import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, get, type Server } from 'node:http';
import { type AddressInfo, createConnection, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { ServerMessage, WorldMessage } from '@terrain/shared/protocol/messages.ts';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { type ClientOptions, WebSocket } from 'ws';
import { openSaves, type Saves } from './saves.ts';
import { openWorld } from './sockets.ts';

let server: Server;
let host: string;
let folder: string;
let saves: Saves;
/** What the server complained about. Any test that expects a complaint must take it out. */
let complaints: unknown[];
const devices: WebSocket[] = [];

beforeEach(async () => {
  complaints = [];
  vi.spyOn(console, 'error').mockImplementation((complaint) => complaints.push(complaint));
  folder = await mkdtemp(path.join(tmpdir(), 'terrain-'));
  saves = openSaves(folder, {
    backUpEveryMinutes: 60,
    latestBackupsToKeep: 1,
    daysOfBackupsToKeep: 1,
  });
  server = createServer();
  openWorld(
    server,
    {
      ticksPerSecond: 100,
      mostTicksToCatchUp: 10,
      pace: { walkMetresPerSecond: 2, runMetresPerSecond: 6 },
      silentAfterSeconds: 0.3,
      saveEverySeconds: 0.05,
    },
    saves,
  );
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  host = `127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  for (const socket of devices.splice(0)) socket.terminate();
  await new Promise((closed) => server.close(closed));
  saves.close();
  await rm(folder, { recursive: true });
  vi.restoreAllMocks();
  expect(complaints).toEqual([]);
});

/** Opens a socket the way a browser showing the game would. */
function connect(options: ClientOptions = {}, address = '/world') {
  const socket = new WebSocket(`ws://${host}${address}`, { origin: `http://${host}`, ...options });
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

test('a device sent away for junk is out at once, though it ignores the goodbye and plays on', async () => {
  const good = await join();
  const bad = await stubbornDevice();
  await good.until(() => good.sees(bad.you));
  const start = good.sees(bad.you);
  bad.say('junk');
  const walking = setInterval(() => bad.say(walkForward), 10);
  await good.until(() => !good.sees(bad.you));
  await bad.cutOff;
  clearInterval(walking);
  const seen = good.messages.flatMap((message) =>
    message.type === 'world' ? message.players.filter((player) => player.id === bad.you) : [],
  );
  expect(seen.filter((place) => place.z !== start?.z)).toEqual([]);
});

/** A device that joins and answers every check, but takes no notice of being told to leave. */
async function stubbornDevice() {
  const connection = await new Promise<Socket>((connected, failed) => {
    const headers = {
      origin: `http://${host}`,
      connection: 'Upgrade',
      upgrade: 'websocket',
      'sec-websocket-version': '13',
      'sec-websocket-key': Buffer.alloc(16).toString('base64'),
    };
    const request = get(`http://${host}/world`, { headers });
    request.on('upgrade', (_, socket, alreadyRead) => {
      socket.unshift(alreadyRead);
      connected(socket);
    });
    request.on('error', failed);
  });
  const TEXT = 0x81;
  const PONG = 0x8a;
  // Short frames only, with a mask of zeros, which leaves what they carry as it is.
  const frame = (kind: number, content: string) => {
    const head = Buffer.from([kind, 0x80 | content.length, 0, 0, 0, 0]);
    if (connection.writable) connection.write(Buffer.concat([head, Buffer.from(content)]));
  };
  const cutOff = new Promise((closed) => connection.on('close', closed));
  connection.on('error', () => {});
  const you = await new Promise<number>((welcomed) => {
    connection.on('data', (data) => {
      const text = data.toString('latin1');
      const id = /"you":(\d+)/.exec(text)?.[1];
      if (id) welcomed(Number(id));
      const check = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/.exec(text)?.[0];
      if (check) frame(PONG, check);
    });
  });
  return { you, cutOff, say: (text: string) => frame(TEXT, text) };
}

test.each<[string, ClientOptions, string]>([
  ['a page from another website', { origin: 'https://example.com' }, '/world'],
  ['a page from another port on this computer', { origin: 'http://127.0.0.1:1' }, '/world'],
  ['a program that does not say where it is from', { origin: undefined }, '/world'],
  [
    'a website that points its own name at this computer',
    { origin: 'http://game.example', headers: { host: 'game.example' } },
    '/world',
  ],
  ['any other address', {}, '/other'],
])('%s cannot connect', async (_, options, path) => {
  const device = connect(options, path);
  await device.until(() => device.state() === 'refused');
  expect(device.messages).toEqual([]);
});

test('a device that claims to be there without reading anything is taken out', async () => {
  const one = await join();
  const deaf = await join({ autoPong: false });
  await one.until(() => one.sees(deaf.you));
  deaf.socket.pause();
  const claiming = setInterval(() => deaf.socket.pong(), 20);
  await one.until(() => !one.sees(deaf.you));
  clearInterval(claiming);
  expect(one.state()).toBe('open');
});

test('a refused visitor who hangs up abruptly does not stop the game for others', async () => {
  const device = await join();
  const crashes: unknown[] = [];
  const crash = (error: unknown) => crashes.push(error);
  process.on('uncaughtException', crash);
  for (let i = 0; i < 20; i++) {
    const visitor = createConnection((server.address() as AddressInfo).port, '127.0.0.1');
    visitor.on('error', () => {});
    await new Promise<void>((ready) => visitor.on('connect', ready));
    visitor.write(
      `GET /other HTTP/1.1\r\nHost: ${host}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n`,
      () => visitor.resetAndDestroy(),
    );
  }
  const tick = device.latest()?.tick ?? 0;
  await device.until(() => (device.latest()?.tick ?? 0) > tick + 10);
  process.off('uncaughtException', crash);
  expect(crashes).toEqual([]);
});

test('when saving fails, the game goes on and says so once each time it starts failing', async () => {
  const device = await join();
  const { savePlaces } = saves;
  const disk = { full: true, saves: 0 };
  saves.savePlaces = (places) => {
    disk.saves++;
    if (disk.full) throw new Error('disk full');
    savePlaces(places);
  };
  const severalSaves = async () => {
    const from = disk.saves;
    await device.until(() => disk.saves > from + 3);
  };
  const failed = expect.stringContaining('Saving failed');
  await severalSaves();
  expect(complaints).toEqual([failed]);
  disk.full = false;
  await severalSaves();
  disk.full = true;
  await severalSaves();
  expect(complaints.splice(0)).toEqual([failed, failed]);
  disk.full = false;
  expect(device.state()).toBe('open');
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
