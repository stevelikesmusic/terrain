import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join as joined } from 'node:path';
import { paceOf } from '@terrain/shared/biology/pace.ts';
import type { ServerMessage, WorldMessage } from '@terrain/shared/protocol/messages.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { foodPlantsOf } from '@terrain/shared/world/food-plants.ts';
import { plantsOf } from '@terrain/shared/world/plants.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { WebSocket } from 'ws';
import { Connections } from './connections.ts';
import { Gate } from './gate.ts';
import { Living } from './needs/living.ts';
import { openSaves, type Saves } from './saves.ts';
import { openSignIn, type SignIn } from './sign-in.ts';
import { openWorld } from './sockets.ts';
import { NO_LIMITS } from './testing/no-limits.ts';

/** A creature that eats in no time. */
const quick = { ...tuning, eating: { ...tuning.eating, seconds: 0.1 } };
const NUMBER = 0;
const plant = foodPlantsOf(theValley())[NUMBER] as ReturnType<typeof foodPlantsOf>[number];

let server: Server;
let host: string;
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
    saveEverySeconds: 0.05,
    sky: tuning.sky,
    paceOf: (design) => paceOf(design, tuning),
    living: new Living(quick),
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
});

/** A hungry player in front of a plant, and a way to join the world as them. */
function hungryPlayer(name: string, hunger = 0) {
  const player = saves.addPlayer(name);
  saves.savePlaces(new Map([[player, { x: plant.x - 1.2, z: plant.z, heading: Math.PI / 2 }]]));
  saves.saveFood(new Map([[player, { share: 0.1, digesting: 0, hunger }]]));
  const link = signIn.makeLink(player, 'tablet', new Date());
  const cookie = `terrain=${signIn.useLink(link, false, new Date())?.secret}`;
  const join = async () => {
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
    const welcome = await until(() => messages[0]);
    await until(() => latest()?.food);
    return { socket, welcome, until, latest, food: () => latest()?.food };
  };
  return { player, join };
}

test('a device eats from a plant, its friend sees the fruit gone, and it finds its food again', async () => {
  const { player, join } = hungryPlayer('Fern');
  const one = await join();
  expect(one.welcome).toMatchObject({
    eatReach: expect.any(Number),
    eatSeconds: quick.eating.seconds,
  });
  expect(one.food()).toMatchObject({ low: true });
  expect(one.latest()?.picked).toBeUndefined();
  const friend = await hungryPlayer('Moss').join();

  one.socket.send(JSON.stringify({ type: 'eat', after: 0 }));
  await one.until(() => (one.food()?.left ?? 0) > 0.5);
  await friend.until(() => friend.latest()?.picked);
  const [[number, left] = []] = friend.latest()?.picked ?? [];
  expect(number).toBe(NUMBER);
  expect(left).toHaveLength(quick.eating.fruit - 1);

  one.socket.close();
  await once(one.socket, 'close');
  await new Promise((later) => setTimeout(later, 100));
  expect(saves.picked()).toMatchObject([{ plant: NUMBER }]);
  const kept = saves.foodOf(player);
  expect((kept?.share ?? 0) + (kept?.digesting ?? 0)).toBeGreaterThan(0.5);
  const again = await join();
  expect(again.food()?.left).toBeCloseTo((kept?.share ?? 0) + (kept?.digesting ?? 0), 1);
});

test('a friend sees a player eat and at which fruit, and droop when worn out, but not how hungry they are', async () => {
  const fern = await hungryPlayer('Fern', 1).join();
  const moss = await hungryPlayer('Moss').join();
  const you = fern.welcome.type === 'welcome' ? fern.welcome.you : 0;
  const seen = () => moss.latest()?.players.find(({ id }) => id === you);
  await moss.until(() => seen()?.droops);
  expect(seen()).not.toHaveProperty('eats');
  fern.socket.send(JSON.stringify({ type: 'eat', after: 0 }));
  await moss.until(() => seen()?.eats);
  expect(seen()).toEqual({
    ...{ id: you, x: expect.any(Number), z: expect.any(Number), heading: expect.any(Number) },
    ...{ eats: true, droops: true, fruit: { plant: NUMBER, fruit: expect.any(Number) } },
  });
  await moss.until(() => !seen()?.eats);
  expect(seen()).not.toHaveProperty('fruit');
});

test('a friend sees a player eat leaves, and which', async () => {
  const fern = hungryPlayer('Fern');
  const shrub = plantsOf(theValley(), 'shrub')[0];
  if (!shrub) throw new Error('No shrub grows here');
  const at = { x: shrub.x - 1, z: shrub.z, heading: Math.PI / 2 };
  saves.savePlaces(new Map([[fern.player, at]]));
  const { socket, welcome, food, until } = await fern.join();
  const moss = await hungryPlayer('Moss').join();
  const you = welcome.type === 'welcome' ? welcome.you : 0;
  const seen = () => moss.latest()?.players.find(({ id }) => id === you);
  // How far its mouth reaches says where its head goes.
  expect(moss.welcome).toMatchObject({
    friends: [{ id: you, eatReach: welcome.type === 'welcome' && welcome.eatReach }],
  });
  socket.send(JSON.stringify({ type: 'eat', after: 0 }));
  const eats = await until(() => food()?.browsing);
  await moss.until(() => seen()?.eats);
  expect(seen()).toMatchObject({ eats: true, browsing: eats });
  expect(seen()).not.toHaveProperty('peckish');
});

test('a world that starts again takes back the fruit that was picked', () => {
  const picked = [{ plant: NUMBER, fruit: 1, due: Date.now() + 60_000 }];
  saves.savePicked(picked);
  const living = new Living(quick);
  openWorld(createServer(), {
    ...tuning.connection,
    saveEverySeconds: 60,
    sky: tuning.sky,
    paceOf: (design) => paceOf(design, tuning),
    living,
    saves,
    signIn,
    gate: new Gate(signIn, {
      overHttps: false,
      now: Date.now,
      connections: new Connections(NO_LIMITS),
    }),
  });
  expect(living.pickedFruit()).toEqual(picked);
});
