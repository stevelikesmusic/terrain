import { describe, expect, test } from 'vitest';
import { leaningAt } from './lean.ts';

/** Ground that rises evenly, so much for each metre to the east and to the south. */
const slope = (east: number, south: number) => (x: number, z: number) => ({
  height: east * x + south * z,
});
const EAST = Math.PI / 2;
const here = { x: 3, z: -2, heading: EAST };

describe('how a creature that leans with the ground sees a place', () => {
  test('as it is, on level ground: ahead, up, and to its left', () => {
    const seen = leaningAt(slope(0, 0), here, 0.5)([2, 1, -0.5]);
    expect(seen.ahead).toBeCloseTo(2);
    expect(seen.up).toBeCloseTo(1);
    expect(seen.left).toBeCloseTo(0.5);
  });

  test('a place up the slope ahead is level with it, and no higher', () => {
    const seen = leaningAt(slope(0.5, 0), here, 0.5)([2, 1, 0]);
    expect(seen.up).toBeCloseTo(0);
    expect(seen.ahead).toBeCloseTo(Math.hypot(2, 1));
  });

  test('a place square off the slope is right above it, though it stands off to the downhill side', () => {
    const facingUphill = leaningAt(slope(0.5, 0), here, 0.5)([-0.5, 1, 0]);
    expect(facingUphill.ahead).toBeCloseTo(0);
    expect(facingUphill.up).toBeCloseTo(Math.hypot(0.5, 1));
    const sideOn = leaningAt(slope(0, 0.5), here, 0.5)([0, 1, -0.5]);
    expect(sideOn.left).toBeCloseTo(0);
    expect(sideOn.up).toBeCloseTo(Math.hypot(0.5, 1));
  });

  test('whichever way it faces', () => {
    for (const heading of [0, 1, 2.5, -2]) {
      const seen = leaningAt(slope(0.3, -0.4), { ...here, heading }, 0.4)([-0.3, 1, 0.4]);
      expect(seen.up).toBeCloseTo(Math.hypot(0.3, 1, 0.4), 1);
      expect(Math.hypot(seen.ahead, seen.left)).toBeLessThan(0.15);
    }
  });
});
