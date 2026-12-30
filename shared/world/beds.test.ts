import { describe, expect, test } from 'vitest';
import { bedWithin } from './beds.ts';
import map from './valley.json' with { type: 'json' };

const { river, stream, ponds } = map;
const [pond] = ponds as [(typeof ponds)[0]];
/** The middle of the river's first straight run, and the direction straight out from it. */
const [from, to] = river.course as [(typeof river.course)[0], (typeof river.course)[0]];
const long = Math.hypot(to.x - from.x, to.z - from.z);
const beside = (metres: number) =>
  [
    (from.x + to.x) / 2 - ((to.z - from.z) / long) * metres,
    (from.z + to.z) / 2 + ((to.x - from.x) / long) * metres,
  ] as const;

describe('whether the bed of some water comes within a few metres of a place', () => {
  test.each([1, -1])('by the river, on either bank (%i)', (side) => {
    const [x, z] = beside(side * (river.halfWidth + 5));
    expect(bedWithin(x, z, 5.01)).toBe(true);
    expect(bedWithin(x, z, 4.99)).toBe(false);
  });

  test('by a pond, measured straight to its middle', () => {
    const away = (pond.radius + 3) / Math.SQRT2;
    for (const side of [1, -1]) {
      expect(bedWithin(pond.x + side * away, pond.z + side * away, 3.01)).toBe(true);
      expect(bedWithin(pond.x + side * away, pond.z + side * away, 2.99)).toBe(false);
    }
  });

  test('by the stream, at its spring', () => {
    const [spring] = stream.points as [(typeof stream.points)[0]];
    // Straight away from the way it flows.
    const [, next] = stream.points as [unknown, typeof spring];
    const length = Math.hypot(next.x - spring.x, next.z - spring.z);
    const back = stream.halfWidth + 2;
    const x = spring.x - ((next.x - spring.x) / length) * back;
    const z = spring.z - ((next.z - spring.z) / length) * back;
    expect(bedWithin(x, z, 2.01)).toBe(true);
    expect(bedWithin(x, z, 1.99)).toBe(false);
  });

  test('not where players start', () => {
    expect(bedWithin(0, 0, 5)).toBe(false);
  });
});
