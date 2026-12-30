import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { randomRuns } from '../testing/random-runs.ts';
import { type Body, between, gapBetween, nearestSpot } from './bodies-apart.ts';
import { NO_SIZE } from './body-size.ts';

/** In whole millimetres, as devices are told. */
const metres = (min: number, max: number) =>
  fc.integer({ min: min * 1000, max: max * 1000 }).map((whole) => whole / 1000);
const someBody: fc.Arbitrary<Body> = fc.record({
  x: metres(-2, 2),
  z: metres(-2, 2),
  heading: metres(-4, 4),
  behind: metres(0, 1.5),
  ahead: metres(0, 1.5),
  room: metres(0.1, 0.6),
});
const PIECES = 100;
/** Spots all along the middle of a body, from its rear to its front. */
const along = ({ x, z, heading, behind, ahead }: Body) =>
  Array.from({ length: PIECES + 1 }, (_, i) => {
    const on = -behind + ((behind + ahead) * i) / PIECES;
    return { x: x + Math.sin(heading) * on, z: z + Math.cos(heading) * on };
  });
const distance = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);

test('the gap between two bodies is that between the nearest spots of them, however they stand', async () => {
  await fc.assert(
    fc.property(someBody, someBody, (one, other) => {
      let least = Number.POSITIVE_INFINITY;
      for (const a of along(one))
        for (const b of along(other)) least = Math.min(least, distance(a, b));
      const rooms = one.room + other.room;
      // The spots are at most 3 cm apart.
      expect(gapBetween(one, other)).toBeLessThanOrEqual(least - rooms + 1e-9);
      expect(gapBetween(one, other)).toBeGreaterThan(least - rooms - 0.031);
    }),
    randomRuns(60),
  );
});

test('a body that goes the way it is told gets that much further from the other', async () => {
  await fc.assert(
    fc.property(someBody, someBody, (one, other) => {
      const { gap, x, z } = between(one, other);
      expect(Math.hypot(x, z)).toBeCloseTo(1, 9);
      // Those that lie across each other have no nearest spots.
      if (gap < 0.001 - one.room - other.room) return;
      const further = { ...one, x: one.x + x * 0.1, z: one.z + z * 0.1 };
      expect(gapBetween(further, other)).toBeCloseTo(gap + 0.1, 6);
    }),
    randomRuns(300),
  );
});

describe('two bodies that lie across each other', () => {
  const lying: Body = { x: 1, z: 2, heading: 0, behind: 1, ahead: 1, room: 0.25 };

  test('get apart toward the side that the middle of each is on', () => {
    const across = { ...lying, x: 1.3, z: 2.4, heading: Math.PI / 2 };
    const { gap, x, z } = between(across, lying);
    expect(gap).toBe(-0.5);
    expect(x).toBeCloseTo(0.6, 9);
    expect(z).toBeCloseTo(0.8, 9);
  });

  test('also when one lies along the other', () => {
    expect(between({ ...lying, z: 2.5 }, lying)).toEqual({ gap: -0.5, x: 0, z: 1 });
  });

  test('go ahead when they are in the same spot', () => {
    const { gap, x, z } = between({ ...lying, heading: Math.PI / 2 }, lying);
    expect(gap).toBe(-0.5);
    expect(x).toBeCloseTo(1, 9);
    expect(z).toBeCloseTo(0, 9);
  });
});

test('of a body that nobody knows, only the middle counts', () => {
  const unknown = { x: 3, z: 0, heading: 1, ...NO_SIZE };
  expect(gapBetween(unknown, { ...unknown, x: 0 })).toBe(3);
  expect(nearestSpot({ x: 0, z: 0 }, unknown)).toEqual({ x: 3, z: 0 });
});
