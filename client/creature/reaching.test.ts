import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { change } from '@terrain/shared/testing/bodies.ts';
import { strider, trundler } from '@terrain/shared/testing/examples.ts';
import { describe, expect, test } from 'vitest';
import type { Mind } from './mind.ts';
import { quickStanding } from './standing.ts';
import { Stroll } from './strolling.ts';

const FRAME = 1 / 60;
const flat = () => ({ height: 0 });

/** The tallest legs that the builder allows. */
const onStilts = (design: Design) =>
  change(design, ({ parts }) => {
    for (const part of parts) if (part.type === 'leg') part.length = 1500;
  });

/** A creature that stands still. `after` gives where its nose and the lowest point of its body are in the end. */
function creature(design: Design) {
  const stroll = new Stroll(quickStanding(design), { random: () => 0.5 });
  const after = (mind: Mind, seconds = 5) => {
    for (let i = 0; i < seconds / FRAME; i++)
      stroll.go(FRAME, { x: 0, z: 0, heading: 0 }, flat, mind);
    const head = stroll.volumes.find(({ of }) => of === 'head');
    if (!head) throw new Error('It has no head');
    const lowest = Math.min(...stroll.volumes.map(({ to, toRadius }) => to.y - toRadius));
    return { nose: head.to.y, gap: head.to.y - head.toRadius, lowest };
  };
  return { after };
}

describe.each([
  ['a two-legged', onStilts(strider)],
  ['a six-legged', onStilts(trundler)],
])('%s creature on the longest legs', (_, design) => {
  test('bows until its mouth meets the water or the grass, with nothing in the ground', () => {
    const { after } = creature(design);
    const up = after({});
    const down = after({ eats: true });
    expect(down.gap).toBeLessThan(0.15);
    expect(down.lowest).toBeGreaterThan(-0.05);
    expect(after({}).nose).toBeGreaterThan(up.nose - 0.1);
  });
});

describe.each([
  ['the first creature', starter],
  ['one on two legs', strider],
  ['one on six short legs', trundler],
])('%s, eating a fruit', (_, design) => {
  /** A fruit right ahead, so high above the ground. */
  const fruit = (up: number) => ({ eats: true, food: { x: 0, z: 1, up } });

  test('has its mouth at the height of the fruit, or as near to it as its neck allows', () => {
    const { after } = creature(design);
    const level = after({}).nose;
    const ground = after({ eats: true }).nose;
    const middle = (ground + level) / 2;
    expect(Math.abs(after(fruit(middle)).nose - middle)).toBeLessThan(0.1);
  });

  test('lifts its head to a fruit above it', () => {
    const { after } = creature(design);
    const level = after({}).nose;
    expect(after(fruit(level + 0.5)).nose).toBeGreaterThan(level + 0.05);
  });
});
