import { type ChildProcess, spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ServerMessage } from '@terrain/shared/protocol/messages.ts';
import file from '@terrain/shared/tuning/tuning.json' with { type: 'json' };
import { afterEach, beforeEach, expect, test } from 'vitest';
import { WebSocket } from 'ws';
import { everyoneIsGrown } from './testing/grown.ts';
import { signInAt } from './testing/visit.ts';

let folder: string;
/** The device that plays here, which stays signed in when the server restarts. */
let cookie: string | undefined;
const running = new Set<ChildProcess>();
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'terrain-'));
  cookie = undefined;
  everyoneIsGrown(folder);
});
afterEach(async () => {
  await Promise.all([...running].map((server) => stop(server, 'SIGKILL')));
  await rm(folder, { recursive: true });
});

/** Starts the real server with the real settings, and waits until it says where the game is. */
async function start() {
  const server = spawn(process.execPath, [fileURLToPath(new URL('main.ts', import.meta.url))], {
    env: { ...process.env, PORT: '0', TERRAIN_DATA: folder },
  });
  running.add(server);
  let said = '';
  const address = await new Promise<string>((ready, failed) => {
    const listen = (chunk: Buffer) => {
      said += chunk;
      const found = /Terrain is at (\S+)/.exec(said)?.[1];
      if (found) ready(found);
    };
    server.stdout.on('data', listen);
    server.stderr.on('data', listen);
    server.on('close', () => failed(new Error(`The server stopped: ${said}`)));
  });
  cookie ??= await signInAt(address, folder, 'Fern');
  return { server, address };
}

async function stop(server: ChildProcess, signal: 'SIGKILL' | 'SIGTERM') {
  running.delete(server);
  const stopped = new Promise((done) => server.on('close', done));
  server.kill(signal);
  await stopped;
}

/** Walks without pause for this many ticks, and returns how far along the player started and ended. */
async function walkFor(address: string, ticks: number) {
  const socket = new WebSocket(`${address.replace('http', 'ws')}/world`, {
    origin: address,
    headers: { cookie },
  });
  let you = 0;
  let from: number | undefined;
  return new Promise<{ from: number; to: number; leave: () => void }>((done, failed) => {
    socket.on('error', failed);
    socket.on('message', (data) => {
      const message: ServerMessage = JSON.parse(String(data));
      if (message.type === 'welcome') {
        you = message.you;
        return;
      }
      const z = message.players.find((player) => player.id === you)?.z ?? Number.NaN;
      from ??= z;
      if (message.confirmed >= ticks) {
        done({ from, to: z, leave: () => socket.terminate() });
        return;
      }
      const step = { number: message.confirmed + 1, x: 0, z: 1, run: false };
      socket.send(JSON.stringify({ type: 'steps', steps: [step] }));
    });
  });
}

const pace = file.movement.walkMetresPerSecond.value;
const ticksPerSecond = file.connection.ticksPerSecond.value;

test('killing the server in the middle of play loses less than 5 seconds', async () => {
  // Steps are sent one at a time, so 8 seconds of walking takes at least 8 seconds.
  const first = await start();
  const walked = await walkFor(first.address, 8 * ticksPerSecond);
  await stop(first.server, 'SIGKILL');

  const second = await start();
  const back = await walkFor(second.address, 0);
  back.leave();
  // It wades through the stream on the way, which takes a little longer.
  expect(walked.to - walked.from).toBeGreaterThan(7.5 * pace);
  expect(walked.to - back.from).toBeLessThan(5 * pace);
}, 60_000);

test('stopping the server normally loses nothing', async () => {
  const first = await start();
  const walked = await walkFor(first.address, 5);
  await stop(first.server, 'SIGTERM');

  const second = await start();
  const back = await walkFor(second.address, 0);
  back.leave();
  expect(back.from).toBeCloseTo(walked.to, 10);
  expect(back.from).toBeGreaterThan(walked.from);
}, 30_000);

test('a player who leaves comes back to where they were', async () => {
  const { address } = await start();
  const walked = await walkFor(address, 5);
  expect(walked.to).toBeGreaterThan(walked.from);
  walked.leave();
  // The server hears of the leaving a moment later, so look until it has.
  await expect
    .poll(async () => {
      const back = await walkFor(address, 0);
      back.leave();
      return back.from;
    })
    .toBeCloseTo(walked.to, 10);
}, 30_000);
