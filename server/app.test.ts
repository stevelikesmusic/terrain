import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { get } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { createApp, listen } from './app.ts';
import { Connections } from './connections.ts';
import { NO_LIMITS } from './testing/no-limits.ts';
import { Gate } from './gate.ts';
import { openSaves, type Saves } from './saves.ts';
import { openSignIn, type SignIn } from './sign-in.ts';

let outside: string;
let app: ReturnType<typeof createApp>;
let address: string;
let now: number;
let saves: Saves;
let signIn: SignIn;
/** Everything here is asked for by a signed-in device. What strangers get is in gate.test.ts. */
let cookie: string;
const fetch = (url: string) => globalThis.fetch(url, { headers: { cookie } });

beforeEach(async () => {
  outside = await mkdtemp(join(tmpdir(), 'terrain-'));
  const clientFolder = join(outside, 'client');
  await writeFile(join(outside, 'private.txt'), 'not for visitors');
  await mkdir(clientFolder);
  await mkdir(join(outside, 'client-old'));
  await writeFile(join(outside, 'client-old', 'private.txt'), 'not for visitors');
  await writeFile(join(clientFolder, 'index.html'), '<title>Terrain</title>');
  now = 1_000_000;
  saves = openSaves(join(outside, 'data'), {
    backUpEveryMinutes: 60,
    latestBackupsToKeep: 1,
    daysOfBackupsToKeep: 1,
  });
  signIn = openSignIn(join(outside, 'data'), saves);
  const link = signIn.makeLink(saves.addPlayer('Fern'), 'tablet', new Date(now));
  cookie = `terrain=${signIn.useLink(link, false, new Date(now))?.secret}`;
  const connections = new Connections(NO_LIMITS);
  app = createApp({
    clientFolder,
    lengths: { dayLightSeconds: 100, nightSeconds: 50 },
    now: () => now,
    gate: new Gate(signIn, { overHttps: false, now: () => now, connections }),
    saves,
    connections,
    limits: NO_LIMITS,
    allowance: tuning,
  });
  address = await listen(app, 0);
});

afterEach(async () => {
  await new Promise((closed) => app.close(closed));
  signIn.close();
  saves.close();
  await rm(outside, { recursive: true });
});

test('the sky moves on as real time passes', async () => {
  expect(await (await fetch(`${address}/sky`)).json()).toEqual({ phase: 'day', progress: 0 });
  now += 125_000;
  expect(await (await fetch(`${address}/sky`)).json()).toEqual({ phase: 'night', progress: 0.5 });
});

test('a visitor receives the game page as a web page', async () => {
  const response = await fetch(address);
  expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8');
  expect(await response.text()).toBe('<title>Terrain</title>');
});

test('a player gets the page for shaping a creature at /create, and a stranger does not', async () => {
  await writeFile(join(outside, 'client', 'create.html'), '<title>Shape</title>');
  const response = await fetch(`${address}/create`);
  expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8');
  expect(await response.text()).toBe('<title>Shape</title>');
  const stranger = await globalThis.fetch(`${address}/create`);
  expect(stranger.status).toBe(401);
  expect(await stranger.text()).not.toContain('Shape');
});

test.each([
  ['above the game folder', '..%2fprivate.txt'],
  ['in a folder whose name starts the same', '..%2fclient-old%2fprivate.txt'],
])('a file %s cannot be fetched', async (_, path) => {
  const response = await fetch(`${address}/${path}`);
  expect(response.status).toBe(404);
  expect(await response.text()).not.toContain('not for visitors');
});

test('a file with spaces and accents in its name can be fetched', async () => {
  await writeFile(join(outside, 'client', 'fougère géante.txt'), 'tall');
  expect(await (await fetch(`${address}/fougère géante.txt`)).text()).toBe('tall');
});

test('other computers cannot connect while there is no sign-in', () => {
  expect(app.address()).toMatchObject({ address: '127.0.0.1' });
});

test.each([
  ['its own name', 'localhost', 200],
  ['its own number', '127.0.0.1', 200],
  ['the name of another website', 'game.example', 403],
])('a request that calls this computer by %s is answered or refused', async (_, name, status) => {
  const { port } = app.address() as AddressInfo;
  const headers = { host: `${name}:${port}`, cookie };
  const answer = await new Promise<number | undefined>((answered) =>
    get({ host: '127.0.0.1', port, headers }, (response) => {
      response.resume();
      answered(response.statusCode);
    }),
  );
  expect(answer).toBe(status);
});

test('a malformed address is refused and the server keeps running', async () => {
  expect((await fetch(`${address}/%`)).status).toBe(404);
  expect((await fetch(address)).status).toBe(200);
});
