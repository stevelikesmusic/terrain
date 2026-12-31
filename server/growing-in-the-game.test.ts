import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join as joined } from 'node:path';
import type {
  ServerMessage,
  WelcomeMessage,
  WorldMessage,
} from '@terrain/shared/protocol/messages.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { strider } from '@terrain/shared/testing/examples.ts';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { WebSocket } from 'ws';
import { Connections } from './connections.ts';
import { Gate } from './gate.ts';
import { gettingAbout } from './getting-about.ts';
import { GrowingUp } from './growing-up.ts';
import { openSaves, type Saves } from './saves.ts';
import { openSignIn, type SignIn } from './sign-in.ts';
import { openWorld } from './sockets.ts';
import { NO_LIMITS } from './testing/no-limits.ts';

/** A whole childhood in three seconds. */
const quick = { ...tuning, age: { ...tuning.age, babyMinutes: 0.02, youngMinutes: 0.03 } };
const { hatchSize } = tuning.age;

let server: Server;
let folder: string;
let saves: Saves;
let signIn: SignIn;
const devices: WebSocket[] = [];

beforeEach(async () => {
  folder = await mkdtemp(joined(tmpdir(), 'terrain-'));
  saves = openSaves(folder, {
    backUpEveryMinutes: 60,
    latestBackupsToKeep: 1,
    daysOfBackupsToKeep: 1,
  });
  signIn = openSignIn(folder, saves);
  server = createServer();
  openWorld(server, {
    ...tuning.connection,
    saveEverySeconds: 60,
    sky: tuning.sky,
    paceOf: gettingAbout(tuning),
    growing: new GrowingUp(quick),
    saves,
    signIn,
    gate: new Gate(signIn, {
      overHttps: false,
      now: Date.now,
      connections: new Connections(NO_LIMITS),
    }),
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
});

afterEach(async () => {
  for (const socket of devices.splice(0)) socket.terminate();
  await new Promise((closed) => server.close(closed));
  signIn.close();
  saves.close();
  await rm(folder, { recursive: true });
});

/** A new player, and a way to join the world as them again and again. */
function newPlayer(nickname: string) {
  const player = saves.addPlayer(nickname);
  const link = signIn.makeLink(player, 'tablet', new Date());
  const cookie = `terrain=${signIn.useLink(link, false, new Date())?.secret}`;
  const join = async () => {
    const host = `127.0.0.1:${(server.address() as AddressInfo).port}`;
    const socket = new WebSocket(`ws://${host}/world`, {
      origin: `http://${host}`,
      headers: { cookie },
    });
    devices.push(socket);
    const messages: ServerMessage[] = [];
    let wake = () => {};
    socket.on('message', (data) => {
      messages.push(JSON.parse(String(data)));
      wake();
    });
    const until = async <T>(look: () => T | undefined | false): Promise<T> => {
      for (;;) {
        const seen = look();
        if (seen) return seen;
        await new Promise<void>((arrived) => {
          wake = arrived;
        });
      }
    };
    const latest = () => messages.findLast((m): m is WorldMessage => m.type === 'world');
    const welcome = (await until(() => messages[0])) as WelcomeMessage;
    await until(latest);
    /** The size of a player as this device hears of it. Those of whom nothing is said are grown. */
    const sizeOf = (id: number) => latest()?.players.find((one) => one.id === id)?.size ?? 1;
    const leave = async () => {
      socket.close();
      await once(socket, 'close');
      await new Promise((later) => setTimeout(later, 100));
    };
    return { welcome, until, latest, sizeOf, leave, you: welcome.you };
  };
  return { player, join };
}

test('a new player hatches, and both they and a friend see it grow up', async () => {
  const one = await newPlayer('Fern').join();
  expect(one.welcome.hatches).toBe(true);
  expect(one.latest()?.stage).toBe('baby');
  expect(one.latest()?.growth?.size).toBeLessThan(hatchSize + 0.2);
  const friend = await newPlayer('Moss').join();
  await friend.until(() => friend.sizeOf(one.you) < 1);
  await one.until(() => one.latest()?.stage === 'young');
  const { size } = one.latest()?.growth ?? { size: 0 };
  expect(size).toBeGreaterThan(hatchSize);
  expect(size).toBeLessThan(1);
  await one.until(() => one.latest()?.stage === 'adult');
  expect(one.latest()?.growth?.size).toBe(1);
  await friend.until(() => friend.sizeOf(one.you) === 1);
});

test('one that leaves as a baby comes back as big as it was, and does not hatch again', async () => {
  const { player, join } = newPlayer('Fern');
  const one = await join();
  await one.until(() => (one.latest()?.growth?.size ?? 0) > hatchSize + 0.1);
  await one.leave();
  const kept = saves.growthOf(player) as number;
  expect(kept).toBeGreaterThan(0.1);
  expect(kept).toBeLessThan(0.9);
  // Nobody is here, so nobody grows.
  await new Promise((later) => setTimeout(later, 500));
  expect(saves.growthOf(player)).toBe(kept);
  // In another shape, it is still as old.
  saves.saveCreature(player, strider);
  const again = await join();
  expect(again.welcome.hatches).toBeUndefined();
  expect(again.welcome.creature).toEqual(strider);
  expect(again.latest()?.growth?.size).toBeCloseTo(hatchSize + (1 - hatchSize) * kept, 1);
});

test('one that was grown when it was saved is grown at once, and never hatches', async () => {
  const { player, join } = newPlayer('Fern');
  saves.saveGrowth(new Map([[player, 1]]));
  const one = await join();
  expect(one.welcome.hatches).toBeUndefined();
  expect(one.latest()?.stage).toBe('adult');
  expect(one.sizeOf(one.you)).toBe(1);
});
