import { expect, test } from 'vitest';
import { CLOSED_BECAUSE, MOST_MESSAGE_BYTES, readDeviceMessage, type Step } from './messages.ts';

const step: Step = { number: 1, x: 0.5, z: -1, run: true };
const steps = (...list: unknown[]) => JSON.stringify({ type: 'steps', steps: list });

test('steps arrive as they were sent', () => {
  const second = { ...step, number: 2, run: false };
  expect(readDeviceMessage(steps(step, second))).toEqual({ type: 'steps', steps: [step, second] });
});

test('the longest message a real client sends is accepted, and fits the byte limit', () => {
  const list = Array.from({ length: 60 }, (_, i) => ({
    number: 4_000_000_000 + i,
    x: -0.12345678901234568,
    z: -0.12345678901234568,
    run: false,
  }));
  expect(readDeviceMessage(steps(...list))?.steps).toHaveLength(60);
  expect(steps(...list).length).toBeLessThan(MOST_MESSAGE_BYTES);
  expect(readDeviceMessage(steps(...list, step))).toBeUndefined();
});

test('a step says which animals its player saw, and the longest such message fits too', () => {
  const list = Array.from({ length: 60 }, (_, i) => ({
    number: 4_000_000_000 + i,
    x: -0.12345678901234568,
    z: -0.12345678901234568,
    run: false,
    sees: 4_000_000_000,
  }));
  expect(readDeviceMessage(steps(...list))?.steps).toEqual(list);
  expect(steps(...list).length).toBeLessThan(MOST_MESSAGE_BYTES);
});

test('a step says when it leads out of another player, and the longest such message fits too', () => {
  const list = Array.from({ length: 60 }, (_, i) => ({
    number: 4_000_000_000 + i,
    x: -0.12345678901234568,
    z: -0.12345678901234568,
    run: false,
    sees: 4_000_000_000,
    out: true,
  }));
  expect(readDeviceMessage(steps(...list))?.steps).toEqual(list);
  expect(steps(...list).length).toBeLessThan(MOST_MESSAGE_BYTES);
  expect(readDeviceMessage(steps({ ...step, out: false }))?.steps).toEqual([step]);
  expect(Object.keys(readDeviceMessage(steps(step))?.steps?.[0] ?? {})).not.toContain('out');
});

test.each<[string, string]>([
  ['a way out that is neither yes nor no', steps({ ...step, out: 1 })],
  ['a moment that is not a number', steps({ ...step, sees: 'now' })],
  ['a moment that is not whole', steps({ ...step, sees: 1.5 })],
  ['not JSON', 'hello'],
  ['nothing', 'null'],
  ['an unknown type', JSON.stringify({ type: 'teleport', steps: [] })],
  ['no list', JSON.stringify({ type: 'steps' })],
  ['an empty step', steps(null)],
  ['a push that is not a number', steps({ ...step, x: 'fast' })],
  ['an endless push', steps(step).replace('0.5', '1e999')],
  ['no run choice', steps({ ...step, run: undefined })],
  ['a number that is not whole', steps({ ...step, number: 1.5 })],
  ['a number before the first step', steps({ ...step, number: 0 })],
  ['a number too big to count on from', steps({ ...step, number: 1e300 })],
])('%s is refused', (_, text) => {
  expect(readDeviceMessage(text)).toBeUndefined();
});

test('one bad step spoils the whole message, even among good ones', () => {
  expect(readDeviceMessage(steps(step, { ...step, number: -1 }))).toBeUndefined();
});

test('anything extra a device adds is dropped, not passed on', () => {
  expect(readDeviceMessage(steps({ ...step, speed: 99 }))?.steps).toEqual([step]);
});

test('a device can tell why it was disconnected, and never takes it for a reason of the browser', () => {
  const { playingElsewhere, worldFull, signedOut } = CLOSED_BECAUSE;
  // The numbers that are left to games and other programs.
  const ours = [playingElsewhere, worldFull, signedOut].filter((why) => why >= 4000 && why < 5000);
  expect(new Set(ours).size).toBe(3);
});

test('a wish to drink says after which step, and anything extra is dropped', () => {
  const text = JSON.stringify({ type: 'drink', after: 12, water: 'all of it' });
  expect(readDeviceMessage(text)).toEqual({ type: 'drink', after: 12 });
  expect(readDeviceMessage(JSON.stringify({ type: 'drink', after: 0 }))).toEqual({
    type: 'drink',
    after: 0,
  });
});

test.each([
  ['no step', undefined],
  ['a step before the first', -1],
  ['a step that is not whole', 1.5],
  ['a step that is not a number', '3'],
  ['a step too big to count on from', 1e300],
])('a wish to drink after %s is refused', (_, after) => {
  expect(readDeviceMessage(JSON.stringify({ type: 'drink', after }))).toBeUndefined();
});

test('a wish to eat says after which step, and anything extra is dropped', () => {
  const text = JSON.stringify({ type: 'eat', after: 7, plant: 3 });
  expect(readDeviceMessage(text)).toEqual({ type: 'eat', after: 7 });
  expect(readDeviceMessage(JSON.stringify({ type: 'eat', after: -1 }))).toBeUndefined();
});
