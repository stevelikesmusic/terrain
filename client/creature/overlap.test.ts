import { expect, test } from 'vitest';
import { overlap, touching } from './overlap.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';

/** A flat foot 400 mm long, 200 mm wide and 100 mm high, pointing forward from here. */
const foot = (x: number, y: number, z: number): Volume => ({
  of: 'foot',
  from: { x, y, z: z + 0.1 },
  to: { x, y, z: z + 0.3 },
  fromRadius: 0.1,
  toRadius: 0.1,
  tall: 0.5,
});

test.each([
  ['side by side, 50 mm apart', foot(0.25, 0, 0), -0.05],
  ['side by side, 50 mm into each other', foot(0.15, 0, 0), 0.05],
  ['one behind the other, 50 mm apart', foot(0, 0, 0.45), -0.05],
  ['one behind the other, 50 mm into each other', foot(0, 0, 0.35), 0.05],
  ['one above the other, 50 mm apart', foot(0, 0.15, 0), -0.05],
  ['one above the other, 50 mm into each other', foot(0, 0.05, 0), 0.05],
])('two flat feet %s', (_, other, metres) => {
  expect(overlap(foot(0, 0, 0), other)).toBeCloseTo(metres, 6);
  expect(overlap(other, foot(0, 0, 0))).toBeCloseTo(metres, 6);
});

/** A flat foot 200 mm long, 400 mm wide and 100 mm high, with its middle here. */
const wideFoot = (x: number, y: number, z: number): Volume => ({
  ...foot(0, 0, 0),
  from: { x: x - 0.1, y, z },
  to: { x: x + 0.1, y, z },
});

test.each([
  ['side by side, 50 mm apart', wideFoot(0.45, 0, 0), -0.05],
  ['side by side, 50 mm into each other', wideFoot(0.35, 0, 0), 0.05],
  ['one behind the other, 50 mm apart', wideFoot(0, 0, 0.25), -0.05],
  ['one above the other, 50 mm apart', wideFoot(0, 0.15, 0), -0.05],
  ['one above the other, 50 mm into each other', wideFoot(0, 0.05, 0), 0.05],
])('two feet wider than long, %s', (_, other, metres) => {
  expect(overlap(wideFoot(0, 0, 0), other)).toBeCloseTo(metres, 6);
  expect(overlap(other, wideFoot(0, 0, 0))).toBeCloseTo(metres, 6);
});

test('a thin leg through the middle of a body, far from both ends, is noticed', () => {
  const body: Volume = {
    of: 'trunk',
    from: { x: 0, y: 1, z: -1 },
    to: { x: 0, y: 1, z: 1 },
    fromRadius: 0.2,
    toRadius: 0.2,
    tall: 1.5,
  };
  const leg: Volume = {
    of: 'shin',
    limb: '1 left',
    from: { x: -2, y: 1.05, z: 0.1 },
    to: { x: 2, y: 1.05, z: 0.1 },
    fromRadius: 0.01,
    toRadius: 0.01,
    tall: 1,
  };
  expect(overlap(leg, body)).toBeGreaterThan(0.2);
});

test.each([
  ['10 mm into each other are close enough to look right', 0.09, 0],
  ['30 mm into each other are touching', 0.07, 2],
])('two legs %s', (_, apart, found) => {
  const shin = (limb: string, x: number): Volume => ({
    of: 'shin',
    limb,
    from: { x, y: 0.5, z: 0 },
    to: { x, y: 0, z: 0 },
    fromRadius: 0.05,
    toRadius: 0.05,
    tall: 1,
  });
  expect(touching([shin('1 left', 0), shin('2 left', apart)])).toHaveLength(found);
});
