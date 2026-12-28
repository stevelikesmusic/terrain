import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { createApp } from './app.ts';

let outside: string;
let app: ReturnType<typeof createApp>;
let address: string;
let now: number;

beforeEach(async () => {
  outside = await mkdtemp(join(tmpdir(), 'terrain-'));
  const clientFolder = join(outside, 'client');
  await writeFile(join(outside, 'private.txt'), 'not for visitors');
  await mkdir(clientFolder);
  await writeFile(join(clientFolder, 'index.html'), '<title>Terrain</title>');
  now = 1_000_000;
  app = createApp({
    clientFolder,
    lengths: { dayLightSeconds: 100, nightSeconds: 50 },
    now: () => now,
  });
  await new Promise<void>((ready) => app.listen(0, '127.0.0.1', ready));
  address = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});

afterEach(async () => {
  await new Promise((closed) => app.close(closed));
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

test('files outside the game folder cannot be fetched', async () => {
  const response = await fetch(`${address}/..%2fprivate.txt`);
  expect(response.status).toBe(404);
  expect(await response.text()).not.toContain('not for visitors');
});

test('a malformed address is refused and the server keeps running', async () => {
  expect((await fetch(`${address}/%`)).status).toBe(404);
  expect((await fetch(address)).status).toBe(200);
});
