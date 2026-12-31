import { describe, expect, test } from 'vitest';
import { GROWN, paceAtSize, sizeAt } from './growing.ts';
import type { Pace } from './walk.ts';

const grown: Pace = {
  walkMetresPerSecond: 3,
  runMetresPerSecond: 8,
  stopShortOfEdgeMetres: 8,
  roomMetres: 0.4,
  turnAsideMetres: 0.5,
  size: { behind: 0.2, ahead: 0.4, room: 0.4 },
  swimming: { metresPerSecond: 2, draughtMetres: 0.8 },
};

describe('a creature that is still growing', () => {
  test('takes up as much less room and water as it is smaller, and goes slower by less than that', () => {
    expect(paceAtSize(grown, 0.25)).toEqual({
      walkMetresPerSecond: 1.5,
      runMetresPerSecond: 4,
      stopShortOfEdgeMetres: 8,
      roomMetres: 0.1,
      turnAsideMetres: 0.5,
      size: { behind: 0.05, ahead: 0.1, room: 0.1 },
      swimming: { metresPerSecond: 1, draughtMetres: 0.2 },
    });
  });

  test('gets no room and no swimming that its body does not have', () => {
    const plain = { walkMetresPerSecond: 3, runMetresPerSecond: 8 };
    expect(paceAtSize(plain, 0.25)).toEqual({ walkMetresPerSecond: 1.5, runMetresPerSecond: 4 });
  });

  test('has its new size from the step it was announced for, and the one before until then', () => {
    const growth = { size: 0.5, before: 0.4, from: 20 };
    expect([19, 20, 21].map((step) => sizeAt(growth, step))).toEqual([0.4, 0.5, 0.5]);
  });

  test('is as its design says once it is grown', () => {
    expect(sizeAt(GROWN, 1)).toBe(1);
    expect(paceAtSize(grown, 1)).toEqual(grown);
  });
});
