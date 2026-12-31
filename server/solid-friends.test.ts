import type { Body } from '@terrain/shared/movement/bodies-apart.ts';
import { gapBetween } from '@terrain/shared/movement/bodies-apart.ts';
import type { ServerMessage, WorldMessage } from '@terrain/shared/protocol/messages.ts';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { WebSocket } from 'ws';
import { type RealServer, realServer } from './testing/real-server.ts';
import { signInAt } from './testing/visit.ts';

let server: RealServer;
const devices: WebSocket[] = [];
beforeEach(async () => {
  server = await realServer();
});
afterEach(async () => {
  for (const socket of devices.splice(0)) socket.terminate();
  await server.close();
});

/** A device of this player in the real game. */
async function open(cookie: string) {
  const socket = new WebSocket(`${server.address.replace('http', 'ws')}/world`, {
    origin: server.address,
    headers: { cookie },
  });
  devices.push(socket);
  const messages: ServerMessage[] = [];
  socket.on('message', (data) => messages.push(JSON.parse(String(data))));
  const latest = () => messages.findLast((one): one is WorldMessage => one.type === 'world');
  await expect.poll(latest).toBeDefined();
  const first = messages[0];
  if (first?.type !== 'welcome') throw new Error('Nobody was welcome');
  const { you, pace, friends = [] } = first;
  const placeOf = (id: number) => latest()?.players.find((one) => one.id === id);
  let number = 0;
  /** Pushes this way for so many ticks, as a device does. */
  const push = async (x: number, z: number, ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      const step = { number: ++number, x, z, run: false, sees: latest()?.tick };
      socket.send(JSON.stringify({ type: 'steps', steps: [step] }));
      await new Promise((later) => setTimeout(later, 1000 * first.tickSeconds));
    }
    await expect.poll(() => latest()?.confirmed).toBe(number);
  };
  return { you, pace, friends, messages, placeOf, push };
}

test('two who start at the same place stand apart, know how big the other is, and never get into each other', async () => {
  const fern = await open(await signInAt(server.address, server.data, 'Fern'));
  const cookie = await signInAt(server.address, server.data, 'Moss');
  const moss = await open(cookie);
  expect(moss.friends).toMatchObject([{ id: fern.you, size: fern.pace.size }]);
  await expect
    .poll(() => fern.messages.find(({ type }) => type === 'friend'))
    .toMatchObject({
      size: moss.pace.size,
    });
  const body = (id: number, { size } = fern.pace) => ({ ...moss.placeOf(id), ...size }) as Body;
  expect(gapBetween(body(moss.you), body(fern.you))).toBeGreaterThan(0);

  const friend = body(fern.you);
  const { x, z } = body(moss.you);
  const far = Math.hypot(friend.x - x, friend.z - z);
  const alone = { behind: 0, ahead: 0, room: moss.pace.roomMetres ?? 0 };
  await moss.push((friend.x - x) / far, (friend.z - z) / far, 20);
  expect(gapBetween({ ...body(moss.you), ...alone }, friend)).toBeGreaterThan(-0.01);
  // Nobody was moved by that.
  expect(body(fern.you)).toEqual(friend);

  // Going on on another device changes neither where they are nor how big they are.
  const before = body(moss.you);
  const again = await open(cookie);
  expect(again.you).toBe(moss.you);
  expect({ ...again.placeOf(again.you), ...again.pace.size }).toEqual(before);
  expect(again.friends).toMatchObject([{ id: fern.you, size: fern.pace.size }]);
});
