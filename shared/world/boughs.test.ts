import { describe, expect, test } from 'vitest';
import { starter } from '../design/starter.ts';
import { sizeOf } from '../movement/body-size.ts';
import { browseInReach } from '../movement/browse-in-reach.ts';
import { mouthAhead } from '../movement/mouth-ahead.ts';
import { mouthTop } from '../movement/mouth-top.ts';
import { tuning } from '../testing/bodies.ts';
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
  // How high the mouths of two clearly tall bodies get: long legs, and legs longer still.
  test.each([1.4, 1.52])('a quarter to a half for a clearly tall one, at %s m', (top) => {
    expect(reached(top)).toBeGreaterThan(0.25);
    expect(reached(top)).toBeLessThan(0.5);
  });

  test('most for the tallest that may be made', () => {
    expect(reached(2.2)).toBeGreaterThan(0.6);
  });
});

// By where the leaves are drawn, which is what decides: a creature that stands uphill of a tree has them lower down.
describe('the trees the first creature gets a meal from', () => {
  const { ahead, room } = sizeOf(starter, tuning.trunks);
  const mouth = { metres: ahead + room, top: mouthTop(starter), ahead: mouthAhead(starter) };

  /** Whether there is anywhere round this tree, on the valley's side of its edge, where it can eat from it. */
  const eatsFrom = (at: number) =>
    [boughOf(at), trees[at]].some(
      (target) =>
        target &&
        [0, 1, 2, 3, 4, 5, 6, 7].some((side) => {
          const from = (side * Math.PI) / 4;
          for (let far = 0.3; far <= 4; far += 0.3) {
            const x = target.x + Math.sin(from) * far;
            const z = target.z + Math.cos(from) * far;
            const place = { x, z, heading: from + Math.PI };
            if (browseInReach('tree', place, mouth, (one) => one === at) === at) return true;
          }
          return false;
        }),
    );

  test('are none on level ground, and fewer than one in ten in all', () => {
    // Every seventh tree: all of them take too long to walk round.
    const looked = trees.map((_, at) => at).filter((at) => at % 7 === 0);
    const got = looked.filter(eatsFrom);
    const level = got.filter((at) => {
      const { slope } = valley.groundAt(trees[at]?.x ?? 0, trees[at]?.z ?? 0);
      return Math.hypot(slope.x, slope.z) < 0.15;
    });
    expect(level).toEqual([]);
    expect(got.length).toBeGreaterThan(0);
    expect(got.length / looked.length).toBeLessThan(0.1);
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
