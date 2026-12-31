import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join as joined } from 'node:path';
import { paceOf } from '@terrain/shared/biology/pace.ts';
import type { ServerMessage, WorldMessage } from '@terrain/shared/protocol/messages.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { WebSocket } from 'ws';
import map from '../shared/world/valley.json' with { type: 'json' };
import { Connections } from './connections.ts';
import { Gate } from './gate.ts';
import { Living } from './needs/living.ts';
import { openSaves, type Saves } from './saves.ts';
import { openSignIn, type SignIn } from './sign-in.ts';
import { openWorld } from './sockets.ts';
import { NO_LIMITS } from './testing/no-limits.ts';

/** A creature that loses all its water in a few seconds, and drinks in no time. */
const quick = {
  ...tuning,
  needs: { ...tuning.needs, waterLoss: 1 },
  reserves: { ...tuning.reserves, parchMinutes: 0.05 },
  drinking: { ...tuning.drinking, seconds: 0.1, leastMinutes: 0 },
};
const pond = map.ponds[0] as (typeof map.ponds)[number];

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

/** A player by the pond, and a way to join the world as them again and again. */
function playerByThePond() {
  const player = saves.addPlayer('Fern');
  saves.savePlaces(
    new Map([[player, { x: pond.x - pond.radius - 0.5, z: pond.z, heading: Math.PI / 2 }]]),
  );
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
    const water = () => latest()?.water;
    await until(water);
    return { socket, welcome, until, latest, water };
  };
  return { player, join };
}

test('a device sees its water go down and its creature slow, drinks, and finds it all again', async () => {
  expect(theValley().waterAt(pond.x - pond.radius - 0.5, pond.z)).toBeUndefined();
  const { player, join } = playerByThePond();
  const one = await join();
  expect(one.welcome).toMatchObject({
    drinkReach: expect.any(Number),
    drinkSeconds: quick.drinking.seconds,
  });
  await one.until(() => (one.latest()?.slowed?.share ?? 1) < 1);
  expect(one.water()).toMatchObject({ left: 0, low: true });

  one.socket.send(JSON.stringify({ type: 'drink', after: 0 }));
  await one.until(() => (one.water()?.left ?? 0) > 0.5);
  // Some of it gone again, so that what is kept is neither none nor full.
  await one.until(() => (one.water()?.left ?? 1) < 0.9);

  one.socket.close();
  await once(one.socket, 'close');
  await new Promise((later) => setTimeout(later, 100));
  const kept = saves.waterOf(player);
  expect(kept?.share).toBeGreaterThan(0);
  expect(kept?.share).toBeLessThan(1);
  // Nobody is here, so nothing goes down.
  await new Promise((later) => setTimeout(later, 300));
  expect(saves.waterOf(player)).toEqual(kept);

  const again = await join();
  expect(again.water()?.left).toBeCloseTo(kept?.share ?? 0, 1);
});
