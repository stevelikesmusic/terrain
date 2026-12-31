import { describe, expect, test } from 'vitest';
import { browseNear, type LeafyPlant, leafyPlant } from '../world/browse.ts';
import { type Bough, boughOf, boughs } from '../world/boughs.ts';
import { grassSquare } from '../world/grass-squares.ts';
import { plantsOf } from '../world/plants.ts';
import { theValley } from '../world/valley.ts';
import { leafPlaces } from '../world/leaf-places.ts';
import { browseInReach, type Mouth } from './browse-in-reach.ts';
import { leafFor } from './leaf-in-reach.ts';
import type { Place } from './walk.ts';

const EAST = Math.PI / 2;
const mouth = { metres: 1.5, top: 2.5, ahead: 0.5 };
const all = () => true;

/** Open meadow near where players start, clear of the paths. */
const meadow: Place = { x: 6.5, z: 5.5, heading: EAST };
const square = (x: number, z: number) => grassSquare(x, z);

describe('grass is within reach', () => {
  test('underfoot first', () => {
    expect(browseInReach('grass', meadow, mouth, all)).toBe(square(6.5, 5.5));
  });

  test('then in front of the creature, as far as its mouth goes, and never behind or to the side', () => {
    const found = new Set<number>();
    for (;;) {
      const at = browseInReach('grass', meadow, mouth, (square) => !found.has(square));
      if (at === undefined) break;
      found.add(at);
    }
    const ahead = [square(6.5, 5.5), square(7.5, 5.5), square(7.5, 6.5), square(7.5, 4.5)];
    expect(found).toEqual(new Set(ahead));
  });

  test('just behind it, while it still stands over it', () => {
    const behind = square(5.5, 5.5);
    const only = (at: number) => at === behind;
    expect(browseInReach('grass', { ...meadow, x: 6.2 }, mouth, only)).toBe(behind);
    expect(browseInReach('grass', { ...meadow, x: 6.3 }, mouth, only)).toBeUndefined();
  });

  test('at every edge of what the mouth gets to, whichever way the creature faces', () => {
    for (const [heading, x, z] of [
      [EAST, 8.5, 5.5],
      [-EAST, 4.5, 5.5],
      [0, 6.5, 7.5],
      [Math.PI, 6.5, 3.5],
    ] as const) {
      const only = (at: number) => at === square(x, z);
      const facing = { ...meadow, heading };
      expect(browseInReach('grass', facing, { metres: 2, top: 0, ahead: 0.5 }, only)).toBe(
        square(x, z),
      );
      expect(
        browseInReach('grass', facing, { metres: 1.9, top: 0, ahead: 0.5 }, only),
      ).toBeUndefined();
    }
  });
});

const trees = plantsOf(theValley(), 'tree');
/** One without a low branch, so that only its crown is to be had. */
const crowned = trees.findIndex((_, at) => !boughOf(at));
const tree = leafyPlant('tree', crowned) as LeafyPlant;
/** Where the leaves of its crown are, over the ground. */
const leaves = leafPlaces(tree.kind).map(([x, y, z]) => ({
  x: tree.x + (x * Math.cos(tree.turn) + z * Math.sin(tree.turn)) * tree.size,
  z: tree.z + (z * Math.cos(tree.turn) - x * Math.sin(tree.turn)) * tree.size,
  up: y * tree.size,
}));
const only = (at: number) => at === crowned;
/** A mouth that gets to any crown. */
const high = { ...mouth, top: 9 };

/** How far west of the tree a creature that walks at it first has a meal offered, or nothing. */
function firstOffered(from: Mouth, turned = 0) {
  for (let metres = 12; metres > 0; metres -= 0.05) {
    const place = { x: tree.x - metres, z: tree.z, heading: EAST + turned };
    if (browseInReach('tree', place, from, only) === crowned) return place;
  }
  return undefined;
}

describe('leaves are within reach', () => {
  test('only where one is at the mouth, not where the creature merely stands near the plant', () => {
    const place = firstOffered(high) as Place;
    const atMouth = leaves.map(({ x, z }) => Math.hypot(x - place.x - high.ahead, z - place.z));
    expect(Math.min(...atMouth)).toBeLessThan(0.7);
  });

  test('of a mouth that gets high enough, and of no other', () => {
    const lowest = Math.min(...leaves.map(({ up }) => up));
    expect(firstOffered(high)).toBeDefined();
    expect(firstOffered({ ...mouth, top: lowest - 0.5 })).toBeUndefined();
  });

  test('of a creature that faces them, not one that has walked there backwards', () => {
    const place = firstOffered(high) as Place;
    expect(browseInReach('tree', { ...place, heading: -EAST }, high, only)).toBeUndefined();
  });

  test('not once the plant is eaten bare', () => {
    const place = firstOffered(high) as Place;
    expect(browseInReach('tree', place, high, () => false)).toBeUndefined();
  });
});

describe('a plant that has nothing left', () => {
  test('is not offered, however its leaves are in reach', () => {
    for (const from of [0, 1, 2, 3, 4, 5]) {
      for (const far of [0.5, 1, 1.5, 2, 2.5]) {
        const place = {
          x: tree.x + Math.sin(from) * far,
          z: tree.z + Math.cos(from) * far,
          heading: from + Math.PI,
        };
        expect(browseInReach('tree', place, high, () => false)).toBeUndefined();
      }
    }
  });
});

describe('of two plants in reach', () => {
  test('the one with the leaf that is better to get to is taken', () => {
    let [first, second] = [0, 0];
    for (const of of ['sapling', 'shrub', 'fern'] as const) {
      for (let at = 0; at < 300; at++) {
        const one = leafyPlant(of, at);
        if (!one) break;
        for (const other of browseNear(of, one.x, one.z, 4)) {
          if (other.at <= one.at || Math.hypot(other.x - one.x, other.z - one.z) > 4) continue;
          const towards = Math.atan2(other.x - one.x, other.z - one.z);
          for (const share of [0.3, 0.5, 0.7])
            for (const heading of [towards, towards + Math.PI, towards + 1.5, towards - 1.5]) {
              const place = {
                x: one.x + (other.x - one.x) * share,
                z: one.z + (other.z - one.z) * share,
                heading,
              };
              const [a, b] = [one, other].map((plant) => leafFor(plant, place, high));
              if (!a?.inReach || !b?.inReach) continue;
              if (a.off <= b.off) first++;
              else second++;
              const taken = browseInReach(of, place, high, (n) => n === one.at || n === other.at);
              expect(taken).toBe(a.off <= b.off ? one.at : other.at);
            }
        }
      }
    }
    expect(first).toBeGreaterThan(0);
    expect(second).toBeGreaterThan(0);
  });
});

describe('the leaves of a low branch are within reach', () => {
  // A mouth too low for any crown.
  const tall = { metres: 1, top: 1.6, ahead: 0.5 };
  // On level ground, so that the branch is as high for the creature as for its tree.
  const bough = boughs().find(({ low, x, z }) => {
    const { slope } = theValley().groundAt(x, z);
    return low <= 1.4 && Math.hypot(slope.x, slope.z) < 0.08;
  }) as Bough;
  /** This far out from the middle of the bunch, facing back at its trunk. */
  const outFrom = (metres: number): Place => ({
    x: bough.x + bough.way.x * metres,
    z: bough.z + bough.way.z * metres,
    heading: Math.atan2(-bough.way.x, -bough.way.z),
  });
  const only = (at: number) => at === bough.at;

  test('where the mouth is in the bunch', () => {
    expect(browseInReach('tree', outFrom(0.2), tall, only)).toBe(bough.at);
    expect(browseInReach('tree', outFrom(2), tall, only)).toBeUndefined();
  });

  test('not from the other side of the trunk, nor by a mouth that stays below them', () => {
    expect(browseInReach('tree', outFrom(-3), tall, only)).toBeUndefined();
    const short = { ...tall, top: bough.low - 0.3 };
    expect(browseInReach('tree', outFrom(0.2), short, only)).toBeUndefined();
  });
});
