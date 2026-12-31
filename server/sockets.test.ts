import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, get, type Server } from 'node:http';
import { type AddressInfo, createConnection, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { ServerMessage, WorldMessage } from '@terrain/shared/protocol/messages.ts';
import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { paceOf } from '@terrain/shared/biology/pace.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider } from '@terrain/shared/testing/examples.ts';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { type ClientOptions, WebSocket } from 'ws';
import { Connections } from './connections.ts';
import { Gate } from './gate.ts';
import { openSaves, type Saves } from './saves.ts';
import { openSignIn, type SignIn } from './sign-in.ts';
import { openWorld, PLAYING_ELSEWHERE, SIGNED_OUT, WORLD_FULL } from './sockets.ts';
import { NO_LIMITS } from './testing/no-limits.ts';
import { World } from './world.ts';

/** How fast the first creature is. */
const movement = { walkMetresPerSecond: 2, runMetresPerSecond: 6, stopShortOfEdgeMetres: 0 };
let server: Server;
let host: string;
let folder: string;
let saves: Saves;
let signIn: SignIn;
/** When the world began to count its ticks, or a moment before. */
let openedAt: number;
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
  signIn = openSignIn(folder, saves);
  server = createServer();
  openedAt = performance.now();
  openWorld(server, {
    mostPlayers: 12,
    friendsBehindSeconds: 0.1,
    sky: { dayLightSeconds: 100, nightSeconds: 50 },
    ticksPerSecond: 100,
    mostTicksToCatchUp: 10,
    stepsKeptWaiting: 4,
    waitsLessAfterSeconds: 2,
    paceOf: (design) => paceOf(design, { ...tuning, movement }),
    silentAfterSeconds: 0.3,
    saveEverySeconds: 0.05,
    saves,
    signIn,
    gate: new Gate(signIn, {
      overHttps: false,
      now: Date.now,
      connections: new Connections(NO_LIMITS),
    }),
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  host = `127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  for (const socket of devices.splice(0)) socket.terminate();
  await new Promise((closed) => server.close(closed));
  signIn.close();
  saves.close();
  await rm(folder, { recursive: true });
  vi.restoreAllMocks();
  expect(complaints).toEqual([]);
});

/** Signs in a device of this player, or of a new one, and returns its cookie. */
let players = 0;
function newDevice(player = saves.addPlayer(`Player ${++players}`)) {
  const link = signIn.makeLink(player, 'tablet', new Date());
  return { player, cookie: `terrain=${signIn.useLink(link, false, new Date())?.secret}` };
}

/** Opens a socket the way a browser showing the game would. Without a cookie of its own, it is a new player's. */
function connect(options: ClientOptions = {}, address = '/world') {
  const headers = { cookie: newDevice().cookie, ...options.headers };
  const socket = new WebSocket(`ws://${host}${address}`, {
    origin: `http://${host}`,
    ...options,
    headers,
  });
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
  let closedWith: number | undefined;
  socket.on('close', (code) => {
    closedWith = code;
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
  return { socket, messages, until, latest, state: () => state, closedWith: () => closedWith };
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

test('a device is told how long this server makes its days, to light the valley by', async () => {
  const device = await join();
  expect(device.messages[0]).toMatchObject({ sky: { dayLightSeconds: 100, nightSeconds: 50 } });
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

describe('friends are told what a player made', () => {
  const told = (device: { messages: ServerMessage[] }) =>
    device.messages.filter((message) => message.type === 'friend');
  const friendsIn = ({ messages: [first] }: { messages: ServerMessage[] }) =>
    first?.type === 'welcome' ? first.friends : undefined;
  /** A player who saved this creature, on a device of theirs. */
  const playerWith = (creature: Design) => {
    const { player } = newDevice();
    saves.saveCreature(player, creature);
    return { player, join: () => join({ headers: { cookie: newDevice(player).cookie } }) };
  };

  test('whoever joins hears of all who are there, and they hear of the one who joined, once', async () => {
    const fern = await playerWith(strider).join();
    expect(friendsIn(fern)).toEqual([]);
    const moss = await playerWith(ribbon).join();
    expect(friendsIn(moss)).toEqual([{ id: fern.you, creature: strider }]);
    await fern.until(() => fern.sees(moss.you));
    const tick = fern.latest()?.tick ?? 0;
    await fern.until(() => (fern.latest()?.tick ?? 0) > tick + 10);
    expect(told(fern)).toEqual([{ type: 'friend', id: moss.you, creature: ribbon }]);
    expect(told(moss)).toEqual([]);
    // The creature is known before the first word of where it is.
    const first = fern.messages.findIndex(
      (message) => message.type === 'world' && message.players.some(({ id }) => id === moss.you),
    );
    expect(fern.messages.findIndex(({ type }) => type === 'friend')).toBeLessThan(first);
  });

  test('a player who goes on with another creature is seen as that one, and with the same one nothing is said', async () => {
    const fern = playerWith(strider);
    const moss = await join();
    const first = await fern.join();
    await moss.until(() => told(moss).length === 1);
    const same = await fern.join();
    expect(same.you).toBe(first.you);
    saves.saveCreature(fern.player, ribbon);
    await fern.join();
    await moss.until(() => told(moss).length === 2);
    expect(told(moss)).toEqual([
      { type: 'friend', id: first.you, creature: strider },
      { type: 'friend', id: first.you, creature: ribbon },
    ]);
  });

  test('and nothing that says who that is', async () => {
    const { player, join: joinAsFern } = playerWith(strider);
    const fern = await joinAsFern();
    const moss = await join();
    await moss.until(() => moss.sees(fern.you));
    const heard = JSON.stringify([friendsIn(moss), moss.latest()?.players]);
    expect(heard).not.toContain(player);
    expect(heard).not.toContain(saves.nicknameOf(player));
    expect(Object.keys(moss.sees(fern.you) ?? {}).sort()).toEqual(['heading', 'id', 'x', 'z']);
  });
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
async function stubbornDevice(cookie = newDevice().cookie) {
  const connection = await new Promise<Socket>((connected, failed) => {
    const headers = {
      origin: `http://${host}`,
      cookie,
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

test('a refused visitor who never closes is cut off', async () => {
  const { port } = server.address() as AddressInfo;
  const stubborn = createConnection({ port, host: '127.0.0.1', allowHalfOpen: true });
  stubborn.write(
    `GET /elsewhere HTTP/1.1\r\nHost: ${host}\r\nOrigin: http://${host}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n`,
  );
  const [answer] = await once(stubborn, 'data');
  expect(String(answer)).toContain('403');
  const open = () =>
    new Promise<number>((counted) => server.getConnections((_, count) => counted(count)));
  await expect.poll(open, { timeout: 3000 }).toBe(0);
  stubborn.destroy();
});

test.each(['//', '/world?turn=%', 'http://', '*'])(
  'asking to join at %s does not stop the server',
  async (address) => {
    const device = await join();
    const { port } = server.address() as AddressInfo;
    const visitor = createConnection({ port, host: '127.0.0.1' });
    visitor.resume();
    visitor.on('error', () => {});
    visitor.write(
      `GET ${address} HTTP/1.1\r\nHost: ${host}\r\nOrigin: http://${host}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n`,
    );
    await new Promise((closed) => visitor.on('close', closed));
    const tick = device.latest()?.tick ?? 0;
    await device.until(() => (device.latest()?.tick ?? 0) > tick);
    expect(device.state()).toBe('open');
  },
);

/** What a device says that walks these steps towards +z. */
const walk = (from: number, to: number) =>
  JSON.stringify({
    type: 'steps',
    steps: Array.from({ length: to - from + 1 }, (_, i) => ({
      number: from + i,
      x: 0,
      z: 1,
      run: false,
    })),
  });

describe('a player who would be nowhere', () => {
  const told = [expect.stringContaining('keeps their last good place')];
  /** Lets a new player walk a little way, and waits until the place they reached is saved. */
  const walksAndIsSaved = async () => {
    const { player, cookie } = newDevice();
    const device = await join({ headers: { cookie } });
    const from = device.sees(device.you)?.z ?? Number.NaN;
    device.socket.send(walk(1, 10));
    await device.until(() => device.latest()?.confirmed === 10);
    await expect.poll(() => saves.placeOf(player)?.z).toBeGreaterThan(from);
  };

  test('stays where they were when a step leads nowhere, and the others are saved', async () => {
    const { player, cookie } = newDevice();
    const usual = movement.walkMetresPerSecond;
    movement.walkMetresPerSecond = Number.NaN;
    const lost = await join({ headers: { cookie } }).finally(() => {
      movement.walkMetresPerSecond = usual;
    });
    const from = lost.sees(lost.you);
    lost.socket.send(walk(1, 10));
    await lost.until(() => lost.latest()?.confirmed === 10);
    expect(lost.sees(lost.you)).toEqual(from);
    await walksAndIsSaved();
    expect(saves.placeOf(player)?.z).toBe(from?.z);
    expect(complaints.splice(0)).toEqual(told);
  });

  test('keeps nobody else from being saved, even if the world has lost them', async () => {
    const { player, cookie } = newDevice();
    const lost = await join({ headers: { cookie } });
    await expect.poll(() => saves.placeOf(player)).toBeDefined();
    const good = saves.placeOf(player);
    const { placeOf } = World.prototype;
    vi.spyOn(World.prototype, 'placeOf').mockImplementation(function (this: World, id) {
      return id === lost.you ? { x: Number.NaN, z: 0, heading: 0 } : placeOf.call(this, id);
    });
    await walksAndIsSaved();
    expect(saves.placeOf(player)).toEqual(good);
    expect(complaints.splice(0)).toEqual(told);
  });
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
  const startedAt = performance.now();
  while (performance.now() - startedAt < 200); // Nothing else can run meanwhile, and 20 ticks are due.
  /** How many ticks the newest one that arrived is behind the clock. Lost ticks would leave it behind for good. */
  const behind = () => (performance.now() - openedAt) / 10 - (device.latest()?.tick ?? 0);
  // However long the messages take to arrive, one that shows it caught up comes in the end.
  await device.until(() => behind() < 10);
  expect(behind()).toBeGreaterThanOrEqual(0);
});

test.each([
  ['no cookie', () => ''],
  ['a made-up cookie', () => 'terrain=made-up'],
  [
    'the cookie of a removed device',
    () => {
      const { player, cookie } = newDevice();
      signIn.remove(signIn.devices().find((device) => device.player === player)?.id ?? '');
      return cookie;
    },
  ],
  [
    'the cookie of a paused player',
    () => {
      const { player, cookie } = newDevice();
      signIn.pause(player);
      return cookie;
    },
  ],
])('a visitor with %s cannot connect', async (_, cookie) => {
  const device = connect({ headers: { cookie: cookie() } });
  await device.until(() => device.state() === 'refused');
  expect(device.messages).toEqual([]);
});

describe('a player who joins again', () => {
  test('goes on from where they are, as the same one player, and the old connection closes', async () => {
    const { player, cookie } = newDevice();
    const other = await join();
    const old = await join({ headers: { cookie } });
    old.socket.send(walk(1, 10));
    await old.until(() => old.latest()?.confirmed === 10);
    const reached = old.sees(old.you)?.z ?? 0;
    expect(reached).toBeGreaterThan(0);

    const next = await join({ headers: { cookie: newDevice(player).cookie } });
    expect(next.sees(next.you)?.z).toBe(reached);
    await old.until(() => old.state() === 'closed');
    expect(old.closedWith()).toBe(PLAYING_ELSEWHERE);
    expect(other.latest()?.players).toHaveLength(2);

    next.socket.send(walk(1, 5));
    await next.until(() => next.latest()?.confirmed === 5);
    expect(next.sees(next.you)?.z).toBeCloseTo(reached + 0.1);
  });

  test('is not moved or saved by an old connection that froze or will not go', async () => {
    const { player, cookie } = newDevice();
    const old = await stubbornDevice(cookie);
    const next = await join({ headers: { cookie } });
    const walking = setInterval(() => old.say(walk(1, 5)), 5);
    const from = next.sees(next.you)?.z ?? Number.NaN;
    await old.cutOff;
    clearInterval(walking);
    expect(next.sees(next.you)?.z).toBe(from);

    next.socket.send(walk(1, 10));
    await next.until(() => next.latest()?.confirmed === 10);
    const reached = next.sees(next.you)?.z ?? Number.NaN;
    next.socket.close();
    await next.until(() => next.state() === 'closed');
    await expect.poll(() => saves.placeOf(player)?.z).toBeCloseTo(reached);
  });
});

describe('a device that may no longer play', () => {
  test.each([
    ['removed', () => signIn.remove(signIn.devices().at(-1)?.id ?? '')],
    ['paused', () => signIn.pause(signIn.devices().at(-1)?.player ?? '')],
    ['deleted', () => signIn.shutOut(signIn.devices().at(-1)?.player ?? '')],
  ])('because it was %s is cut off at once, and nobody else is', async (_, refuse) => {
    const other = await join();
    const device = await join();
    await other.until(() => other.sees(device.you));
    refuse();
    await device.until(() => device.state() === 'closed');
    expect(device.closedWith()).toBe(SIGNED_OUT);
    await other.until(() => !other.sees(device.you));
    expect(other.state()).toBe('open');
  });

  test('is never saved again once its player is deleted', async () => {
    const other = newDevice();
    await join({ headers: { cookie: other.cookie } });
    const { player, cookie } = newDevice();
    const device = await join({ headers: { cookie } });
    const saved: string[] = [];
    const { savePlaces } = saves;
    saves.savePlaces = (places) => {
      saved.push(...places.keys());
      savePlaces(places);
    };
    saved.length = 0;
    signIn.shutOut(player);
    await device.until(() => device.state() === 'closed');
    await expect.poll(() => saved.length).toBeGreaterThan(3);
    expect(new Set(saved)).toEqual(new Set([other.player]));
  });
});

describe('when all 12 places are taken', () => {
  test('a 13th player is told to wait, and gets in once someone leaves', async () => {
    const playing = await Promise.all(Array.from({ length: 12 }, () => join()));
    const { cookie } = newDevice();
    const waiting = connect({ headers: { cookie } });
    await waiting.until(() => waiting.state() === 'closed');
    expect(waiting.closedWith()).toBe(WORLD_FULL);
    expect(waiting.messages).toEqual([]);
    expect(playing.every((device) => device.state() === 'open')).toBe(true);

    playing[0]?.socket.close();
    await playing[1]?.until(() => playing[1]?.latest()?.players.length === 11);
    await join({ headers: { cookie } });
    // The others hear about it a moment later.
    await expect.poll(() => playing[1]?.latest()?.players.length).toBe(12);
  });

  test('someone who is playing can still go on on another device', async () => {
    const { player, cookie } = newDevice();
    const old = await join({ headers: { cookie } });
    await Promise.all(Array.from({ length: 11 }, () => join()));
    const next = await join({ headers: { cookie: newDevice(player).cookie } });
    await old.until(() => old.state() === 'closed');
    expect(old.closedWith()).toBe(PLAYING_ELSEWHERE);
    expect(next.latest()?.players).toHaveLength(12);
  });
});

describe('a page that joins again by itself', () => {
  /** Someone opens the game on a device of theirs. */
  const open = async (cookie: string) => {
    const page = await join({ headers: { cookie } });
    const [welcome] = page.messages;
    return { ...page, turn: welcome?.type === 'welcome' ? welcome.turn : Number.NaN };
  };
  const again = (cookie: string, turn: unknown) =>
    connect({ headers: { cookie } }, `/world?turn=${turn}`);
  const isRefused = async (page: ReturnType<typeof connect>) => {
    await page.until(() => page.state() === 'closed');
    expect(page.closedWith()).toBe(PLAYING_ELSEWHERE);
    expect(page.messages).toEqual([]);
  };
  const isIn = (page: ReturnType<typeof connect>) => page.until(() => page.latest());

  test('takes the place of its own old connection, and stays the same page', async () => {
    const { cookie } = newDevice();
    const page = await open(cookie);
    const next = again(cookie, page.turn);
    await isIn(next);
    expect(next.messages[0]).toMatchObject({ you: page.you, turn: page.turn });
    await page.until(() => page.state() === 'closed');
  });

  test.each([
    ['still plays there', false],
    ['has left there', true],
  ])('is told that its player went on on another device, who %s', async (_, leaves) => {
    const { player, cookie } = newDevice();
    const phone = await open(cookie);
    const tablet = await open(newDevice(player).cookie);
    if (leaves) {
      tablet.socket.close();
      await tablet.until(() => tablet.state() === 'closed');
    }
    await isRefused(again(cookie, phone.turn));
    if (!leaves) expect(tablet.state()).toBe('open');
    // Opening the game there is a choice, and always works.
    await open(cookie);
  });

  test('gives way to a newer page on the same device', async () => {
    const { cookie } = newDevice();
    const old = await open(cookie);
    const newer = await open(cookie);
    await isRefused(again(cookie, old.turn));
    expect(newer.state()).toBe('open');
  });

  test('gives way to the newest page after the server started anew, whichever comes back first', async () => {
    const { player, cookie } = newDevice();
    const phone = again(cookie, Date.now() - 2000);
    await isIn(phone);
    const tablet = again(newDevice(player).cookie, Date.now() - 1000);
    await isIn(tablet);
    await phone.until(() => phone.state() === 'closed');
    expect(phone.closedWith()).toBe(PLAYING_ELSEWHERE);
    await isRefused(again(cookie, Date.now() - 2000));
    expect(tablet.state()).toBe('open');
  });

  describe('and never learned its turn, since the first answer got lost', () => {
    /** `page` is what a page calls itself. */
    const opened = (cookie: string, page: string) =>
      connect({ headers: { cookie } }, `/world?page=${page}`);
    /** Joining again, a page says how many milliseconds ago it was opened. */
    const retries = (cookie: string, page: string, ago: unknown) =>
      connect({ headers: { cookie } }, `/world?page=${page}&again=${ago}`);
    const MINUTE = 60_000;

    test('takes the place of its own old connection, and gets the turn that it missed', async () => {
      const { cookie } = newDevice();
      const first = opened(cookie, 'phone');
      await isIn(first);
      const next = retries(cookie, 'phone', MINUTE);
      await isIn(next);
      const [missed] = first.messages;
      expect(missed).toMatchObject({ type: 'welcome', turn: expect.any(Number) });
      expect(next.messages[0]).toEqual(missed);
    });

    test.each([
      ['heard its first try', true],
      ['never heard of it', false],
    ])('does not take the game from a page opened later when the server %s', async (_, isHeard) => {
      const { player, cookie } = newDevice();
      if (isHeard) await isIn(opened(cookie, 'phone'));
      const tablet = opened(newDevice(player).cookie, 'tablet');
      await isIn(tablet);
      await isRefused(retries(cookie, 'phone', MINUTE));
      expect(tablet.state()).toBe('open');
    });

    test('keeps the game when a page opened earlier comes back', async () => {
      const { player, cookie } = newDevice();
      const other = newDevice(player).cookie;
      const tablet = await open(other);
      tablet.socket.close();
      await tablet.until(() => tablet.state() === 'closed');
      const phone = retries(cookie, 'phone', 0);
      await isIn(phone);
      await isRefused(again(other, tablet.turn));
      expect(phone.state()).toBe('open');
    });

    test('is known from its first retry on, however long ago it says it was opened', async () => {
      const { cookie } = newDevice();
      const first = retries(cookie, 'phone', 0);
      await isIn(first);
      const second = retries(cookie, 'phone', MINUTE);
      await isIn(second);
      expect(second.messages[0]).toEqual(first.messages[0]);
    });

    test('is not taken for another page without a name, or for one of another player', async () => {
      const { player, cookie } = newDevice();
      await isIn(opened(newDevice().cookie, 'phone'));
      const nameless = await open(newDevice(player).cookie);
      await isRefused(retries(cookie, '', MINUTE));
      await isRefused(retries(cookie, 'phone', MINUTE));
      expect(nameless.state()).toBe('open');
    });

    test.each(['', 'junk', '-1000', '-1e400'])(
      'does not get in when it says it was opened "%s" ms ago and another page plays',
      async (ago) => {
        const { player, cookie } = newDevice();
        const tablet = await open(newDevice(player).cookie);
        await isRefused(retries(cookie, 'phone', ago));
        expect(tablet.state()).toBe('open');
      },
    );
  });

  test('keeps its turn from when it was opened while it waits for a full world', async () => {
    const [someone] = await Promise.all(Array.from({ length: 12 }, () => join()));
    const { player, cookie } = newDevice();
    const wait = async (page: ReturnType<typeof connect>) => {
      const [code, reason] = await once(page.socket, 'close');
      expect(code).toBe(WORLD_FULL);
      return String(reason);
    };
    const phone = await wait(connect({ headers: { cookie } }));
    expect(await wait(again(cookie, phone))).toBe(phone);
    const other = newDevice(player).cookie;
    const tablet = await wait(connect({ headers: { cookie: other } }));
    someone?.socket.close();
    await someone?.until(() => someone.state() === 'closed');
    await isRefused(again(cookie, phone));
    await isIn(again(other, tablet));
  });

  test.each(['', 'junk', '-1', '1e400', Date.now() + 1e9])(
    'is refused with the made-up turn "%s"',
    async (turn) => {
      const { player, cookie } = newDevice();
      const page = await open(newDevice(player).cookie);
      await isRefused(again(cookie, turn));
      expect(page.state()).toBe('open');
    },
  );
});

describe('a device is told which creature its player is', () => {
  test('the one they saved, also when it takes over from another device', async () => {
    const { player, cookie } = newDevice();
    const before = await join({ headers: { cookie } });
    expect(before.messages[0]).toMatchObject({ creature: starter });
    saves.saveCreature(player, strider);
    const after = await join({ headers: { cookie } });
    expect(after.messages[0]).toMatchObject({ creature: strider });
  });
});

test('the server moves a creature at the pace of the body that was saved, whatever its device says', async () => {
  const { player, cookie } = newDevice();
  const before = await join({ headers: { cookie } });
  expect(before.messages[0]).toMatchObject({ pace: movement });
  saves.saveCreature(player, strider);
  const after = await join({ headers: { cookie } });
  const pace = paceOf(strider, { ...tuning, movement });
  expect(pace.walkMetresPerSecond).toBeGreaterThan(2.2);
  expect(after.messages[0]).toMatchObject({ pace });
  const start = after.sees(after.you)?.z ?? Number.NaN;
  const { steps } = JSON.parse(walkForward);
  after.socket.send(JSON.stringify({ type: 'steps', steps, pace: movement, creature: starter }));
  const moved = await after.until(() => {
    const place = after.sees(after.you);
    return place && place.z !== start && place;
  });
  expect(moved.z - start).toBeCloseTo(pace.walkMetresPerSecond / 100, 6);
});
