import { describe, expect, test } from 'vitest';
import { browseSpot } from '../world/browse.ts';
import { type Bough, boughOf, boughs } from '../world/boughs.ts';
import { grassSquare } from '../world/grass-squares.ts';
import { plantsOf } from '../world/plants.ts';
import { theValley } from '../world/valley.ts';
import { browseInReach } from './browse-in-reach.ts';
import type { Place } from './walk.ts';

const EAST = Math.PI / 2;
const mouth = { metres: 1.5, top: 2.5 };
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
      expect(browseInReach('grass', facing, { metres: 2, top: 0 }, only)).toBe(square(x, z));
      expect(browseInReach('grass', facing, { metres: 1.9, top: 0 }, only)).toBeUndefined();
    }
  });
});

const trees = plantsOf(theValley(), 'tree');
/** One without a low branch, so that only its crown is to be had. */
const crowned = trees.findIndex((_, at) => !boughOf(at));
const tree = browseSpot('tree', crowned) as NonNullable<ReturnType<typeof browseSpot>>;
/** This far west of the tree, facing east at it. */
const west = (metres: number, turned = 0): Place => ({
  x: tree.x - metres,
  z: tree.z,
  heading: EAST + turned,
});
const only = (at: number) => at === crowned;

describe('leaves are within reach', () => {
  test('of a mouth that gets as high as the lowest of them', () => {
    const near = west(1);
    expect(browseInReach('tree', near, { metres: 1.5, top: tree.low }, only)).toBe(crowned);
    expect(
      browseInReach('tree', near, { metres: 1.5, top: tree.low - 0.01 }, only),
    ).toBeUndefined();
  });

  test('as far from the trunk as they come and the mouth goes, and no further', () => {
    const edge = tree.out + mouth.metres;
    const high = { ...mouth, top: 9 };
    expect(browseInReach('tree', west(edge - 0.01), high, only)).toBe(crowned);
    expect(browseInReach('tree', west(edge + 0.01), high, only)).toBeUndefined();
  });

  test('of every tree, also where it stands far from the creature', () => {
    for (const [at, { x, z }] of trees.entries()) {
      if (boughOf(at)) continue;
      const spot = browseSpot('tree', at) as NonNullable<ReturnType<typeof browseSpot>>;
      const metres = spot.out + mouth.metres - 0.01;
      for (const side of [-1, 1]) {
        const there = { x: x + side * metres, z, heading: -side * EAST };
        const found = browseInReach('tree', there, { ...mouth, top: 9 }, (n) => n === at);
        expect(found).toBe(at);
      }
    }
  });

  test('all round a creature that is under them, and only ahead of one that is not', () => {
    const high = { ...mouth, top: 9 };
    expect(browseInReach('tree', west(tree.out - 0.01, Math.PI), high, only)).toBe(crowned);
    expect(browseInReach('tree', west(tree.out + 0.01, Math.PI), high, only)).toBeUndefined();
  });

  test('from the nearer of two trees, unless it is eaten bare', () => {
    const pair = trees.flatMap((one, a) =>
      trees.flatMap((other, b) => {
        const apart = Math.hypot(one.x - other.x, one.z - other.z);
        return a < b && apart < 6 ? [[a, b] as const] : [];
      }),
    )[0];
    if (!pair) throw new Error('No two trees stand close');
    const [a, b] = pair;
    const [one, other] = [trees[a], trees[b]] as [(typeof trees)[0], (typeof trees)[0]];
    const between = (share: number): Place => ({
      x: one.x + (other.x - one.x) * share,
      z: one.z + (other.z - one.z) * share,
      heading: Math.atan2(other.x - one.x, other.z - one.z),
    });
    const wide = { metres: 8, top: 9 };
    const of = (at: number) => at === a || at === b;
    expect(browseInReach('tree', between(0.4), wide, of)).toBe(a);
    expect(browseInReach('tree', between(0.6), wide, of)).toBe(b);
    expect(browseInReach('tree', between(0.4), wide, (at) => at === b)).toBe(b);
  });
});

describe('the leaves of a low branch are within reach', () => {
  // A mouth too low for any crown.
  const tall = { metres: 1, top: 1.6 };
  const bough = boughs().find((bough) => bough.low <= tall.top) as Bough;
  /** This far out from the end of the branch, facing back at its trunk. */
  const outFrom = (metres: number): Place => ({
    x: bough.x + bough.way.x * metres,
    z: bough.z + bough.way.z * metres,
    heading: Math.atan2(-bough.way.x, -bough.way.z),
  });
  const only = (at: number) => at === bough.at;

  test('where the branch hangs, as far as the mouth goes', () => {
    expect(browseInReach('tree', outFrom(1.5), tall, only)).toBe(bough.at);
    expect(browseInReach('tree', outFrom(1.7), tall, only)).toBeUndefined();
  });

  test('not from the other side of the trunk, nor by a mouth that stays below them', () => {
    expect(browseInReach('tree', outFrom(-3), tall, only)).toBeUndefined();
    const short = { ...tall, top: bough.low - 0.01 };
    expect(browseInReach('tree', outFrom(1), short, only)).toBeUndefined();
  });
});
