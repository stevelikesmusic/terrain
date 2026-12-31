import { starter } from '@terrain/shared/design/starter.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { change, partsOf } from '@terrain/shared/testing/bodies.ts';
import { trundler } from '@terrain/shared/testing/examples.ts';
import { expect, test } from 'vitest';
import { easeTo } from './easing.ts';
import { quickStanding } from './standing.ts';

const before = quickStanding(trundler).volumes;
const tall = change(trundler, (d) => {
  for (const leg of partsOf(d, 'leg')) leg.length = 700;
});
const after = quickStanding(tall).volumes;
const headHeight = (volumes: typeof before) => volumes.find(({ of }) => of === 'head')?.from.y ?? 0;

test('a body moves to its new pose at the same pace, however often it is drawn', () => {
  const run = (frames: number) => {
    let now = before;
    for (let i = 0; i < frames; i++) now = easeTo(now, after, 0.1 / frames, 10);
    return headHeight(now);
  };
  expect(run(3)).toBeCloseTo(run(12), 6);
  expect(run(3)).toBeGreaterThan(headHeight(before));
  expect(run(3)).toBeLessThan(headHeight(after));
});

test('it gets there, and then stops changing', () => {
  let now = before;
  for (let i = 0; i < 120; i++) now = easeTo(now, after, 1 / 60, 10);
  expect(now).toBe(after);
});

test('new legs grow out of the body', () => {
  const trunk = before.filter(({ limb }) => limb === undefined);
  const first = easeTo(trunk, before, 0.001, 10);
  for (const thigh of first.filter(({ of }) => of === 'thigh')) {
    const long = Math.hypot(thigh.to.x - thigh.from.x, thigh.to.y - thigh.from.y);
    expect(long).toBeLessThan(0.02);
  }
});

test('the front of a head goes along softly, and does not jump ahead', () => {
  const sized = (length: number) =>
    quickStanding(
      change(starter, (d) => {
        for (const head of partsOf(d, 'head')) head.length = length;
      }),
    ).volumes;
  const snout = (volumes: Volume[]) => volumes.find(({ of }) => of === 'head')?.snout ?? 0;
  const [short, long] = [sized(120), sized(360)];
  expect(snout(long) - snout(short)).toBeGreaterThan(0.05);
  expect(snout(easeTo(short, long, 0.001, 10)) - snout(short)).toBeLessThan(0.005);
});
