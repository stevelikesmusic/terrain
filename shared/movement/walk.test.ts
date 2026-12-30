import { describe, expect, test } from 'vitest';
import map from '../world/valley.json' with { type: 'json' };
import { walk } from './walk.ts';

const start = { x: 10, z: 20, heading: 0 };
const pace = { walkMetresPerSecond: 2, runMetresPerSecond: 5 };

test('a push moves the creature that way at walking pace, facing where it goes', () => {
  expect(walk(start, { x: 1, z: 0, run: false }, pace, 0.5)).toEqual({
    x: 11,
    z: 20,
    heading: Math.PI / 2,
  });
});

test('running uses the running pace', () => {
  expect(walk(start, { x: 0, z: 1, run: true }, pace, 0.5)).toEqual({ x: 10, z: 22.5, heading: 0 });
});

test('a half-pushed stick moves at half pace', () => {
  expect(walk(start, { x: 0, z: 0.5, run: false }, pace, 1).z).toBe(21);
});

test('pushing diagonally, or harder than possible, is no faster', () => {
  for (const push of [1, 1000]) {
    const to = walk(start, { x: push, z: push, run: false }, pace, 1);
    expect(Math.hypot(to.x - start.x, to.z - start.z)).toBeCloseTo(2, 10);
  }
});

test('without a push the creature stays and keeps facing the same way', () => {
  const facing = { ...start, heading: 1.2 };
  expect(walk(facing, { x: 0, z: 0, run: true }, pace, 1)).toEqual(facing);
});

describe('at the edge of the valley', () => {
  const short = { ...pace, stopShortOfEdgeMetres: 8 };
  const limit = map.half - 8;
  const push = (x: number, z: number) => ({ x, z, run: true });
  /** Where a creature is after pushing this way for this many ticks. */
  const after = (from: typeof start, x: number, z: number, ticks = 30) => {
    let place = from;
    for (let i = 0; i < ticks; i++) place = walk(place, push(x, z), short, 0.1);
    return place;
  };

  test.each([
    ['east', 1, 0],
    ['west', -1, 0],
    ['south', 0, 1],
    ['north', 0, -1],
  ])('a creature stops short of the %s edge, still facing it', (_, x, z) => {
    const near = { x: x * (limit - 3), z: z * (limit - 3), heading: 0 };
    const there = after(near, x, z);
    expect(there.x).toBeCloseTo(x * limit, 10);
    expect(there.z).toBeCloseTo(z * limit, 10);
    expect(there.heading).toBeCloseTo(Math.atan2(x, z), 10);
    // It stays exactly put while it keeps pushing, so nothing jitters.
    expect(after(there, x, z, 1)).toEqual(there);
  });

  test('a creature pushing at a slant slides along the edge', () => {
    const atEdge = { x: limit, z: 0, heading: 0 };
    const on = after(atEdge, 0.6, 0.8, 1);
    expect(on.x).toBe(limit);
    // As far along as that push goes along anywhere else.
    expect(on.z).toBeCloseTo(0.8 * pace.runMetresPerSecond * 0.1, 10);
  });

  test('a creature pushing into a corner stays in it', () => {
    const corner = after({ x: limit - 1, z: limit - 1, heading: 0 }, 1, 1);
    expect([corner.x, corner.z]).toEqual([limit, limit]);
  });

  test('a creature that is somehow outside is back inside after its next step', () => {
    const outside = { x: map.half + 40, z: -(map.half + 2), heading: 0 };
    expect(after(outside, 0, 1, 1).x).toBe(limit);
    expect(after(outside, -1, 0, 1).z).toBe(-limit);
  });

  test('a creature well inside walks as anywhere', () => {
    expect(walk(start, push(1, 0), short, 0.5)).toEqual(walk(start, push(1, 0), pace, 0.5));
  });
});

test('moves no further and stays in the valley for a push beyond all measure, as a forged message could send', () => {
  const pace = { walkMetresPerSecond: 3, runMetresPerSecond: 8 };
  const from = { x: 0, z: 0, heading: 0 };
  for (const room of [{}, { roomMetres: 0.5 }]) {
    const to = walk(from, { x: 1.7e308, z: 1.7e308, run: false }, { ...pace, ...room }, 1);
    expect(Math.hypot(to.x, to.z)).toBeCloseTo(3, 6);
    expect(to.heading).toBeCloseTo(Math.PI / 4, 6);
  }
});
