import { describe, expect, test } from 'vitest';
import { starter } from '../design/starter.ts';
import { mouthTop } from '../movement/mouth-top.ts';
import { boughOf, boughs } from './boughs.ts';
import { browseSpot } from './browse.ts';
import { plantsOf } from './plants.ts';
import { theValley } from './valley.ts';
import map from './valley.json' with { type: 'json' };

const valley = theValley();
const trees = plantsOf(valley, 'tree');

/** The share of all trees with some leaves no higher than this. */
const reached = (top: number) =>
  trees.filter((_, at) =>
    [browseSpot('tree', at), boughOf(at)].some((spot) => spot && spot.low <= top),
  ).length / trees.length;

describe('how many trees a creature reaches', () => {
  test('none for the first creature', () => {
    expect(reached(mouthTop(starter))).toBe(0);
  });

  // How high the mouths of two clearly tall bodies get: long legs, and legs longer still.
  test.each([1.4, 1.52])('a quarter to a half for a clearly tall one, at %s m', (top) => {
    expect(reached(top)).toBeGreaterThan(0.25);
    expect(reached(top)).toBeLessThan(0.5);
  });

  test('most for the tallest that may be made', () => {
    expect(reached(2.2)).toBeGreaterThan(0.6);
  });
});

describe('a low branch', () => {
  test('is on many trees, not all, and known by the number of its tree', () => {
    expect(boughs().length).toBeGreaterThan(trees.length * 0.6);
    expect(boughs().length).toBeLessThan(trees.length * 0.8);
    for (const bough of boughs()) expect(boughOf(bough.at)).toEqual(bough);
    expect(boughOf(trees.length)).toBeUndefined();
  });

  test('has its leaves out to one side of its trunk, no higher than a tall creature gets', () => {
    const { out, lowest, highest } = map.plants.tree.bough;
    for (const { at, x, z, low, way } of boughs()) {
      const tree = trees[at] as (typeof trees)[number];
      expect(Math.hypot(way.x, way.z)).toBeCloseTo(1);
      expect(x).toBeCloseTo(tree.x + way.x * out);
      expect(z).toBeCloseTo(tree.z + way.z * out);
      expect(low).toBeGreaterThanOrEqual(lowest);
      expect(low).toBeLessThanOrEqual(highest);
    }
    const ways = new Set(boughs().map(({ way }) => `${way.x},${way.z}`));
    expect(ways.size).toBe(8);
  });
});
