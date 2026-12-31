import { describe, expect, test } from 'vitest';
import { BROWSE_SOURCES, browseCount, browseNear, browseSpot, isWithin } from './browse.ts';
import { grassCount, grassSquare } from './grass-squares.ts';
import { plantsOf } from './plants.ts';
import { saplingsOf } from './saplings.ts';
import { theValley } from './valley.ts';

const valley = theValley();

describe('grass among what is browsed', () => {
  test('lies on the ground, a square for each number', () => {
    const at = grassSquare(6.5, 5.5);
    expect(browseSpot('grass', at)).toEqual({ at, x: 6.5, z: 5.5, low: 0, out: 0 });
    expect(browseSpot('grass', -1)).toBeUndefined();
    expect(browseCount('grass')).toBe(grassCount());
  });
});

const lists = {
  tree: plantsOf(valley, 'tree'),
  sapling: saplingsOf(valley),
  shrub: plantsOf(valley, 'shrub'),
  fern: plantsOf(valley, 'fern'),
};

describe('the plants that are browsed', () => {
  test.each([
    // How high the lowest leaves are by shape, and how far out they are picked, for a plant of size 1.
    ['tree', [3, 2.1], 2.2],
    ['sapling', [3, 2.1], 2.2],
    ['shrub', [0, 0], 1],
    ['fern', [0, 0], 0.5],
  ] as const)('%s: each is known by its place in the list of them', (of, low, out) => {
    const list = lists[of];
    expect(browseCount(of)).toBe(list.length);
    for (const shape of [0, 1]) {
      const at = list.findIndex((plant) => plant.shape === shape);
      const { x, z, size } = list[at] as (typeof list)[number];
      expect(browseSpot(of, at)).toEqual({
        at,
        x,
        z,
        low: (low[shape] as number) * size,
        out: out * size,
      });
    }
    expect(browseSpot(of, list.length)).toBeUndefined();
  });

  test.each(['tree', 'sapling', 'shrub', 'fern'] as const)(
    '%s: all those near a place are found, and none from far away',
    (of) => {
      for (const [x, z] of [
        [0, 0],
        [-61.5, 33],
        [80, -80],
      ] as const) {
        const found = browseNear(of, x, z, 12).map(({ at }) => at);
        const near = lists[of].flatMap((plant, at) =>
          Math.abs(plant.x - x) <= 12 && Math.abs(plant.z - z) <= 12 ? [at] : [],
        );
        expect(near.filter((at) => !found.includes(at))).toEqual([]);
        expect(new Set(found).size).toBe(found.length);
        for (const at of found) {
          const plant = lists[of][at] as { x: number; z: number };
          expect(Math.max(Math.abs(plant.x - x), Math.abs(plant.z - z))).toBeLessThan(20);
        }
      }
    },
  );

  test('are near a place or not by their middle', () => {
    const { x, z } = lists.tree[0] as { x: number; z: number };
    expect(isWithin('tree', 0, { x: x + 3, z: z + 4 }, 5)).toBe(true);
    expect(isWithin('tree', 0, { x: x + 3, z: z + 4 }, 4.9)).toBe(false);
    expect(isWithin('tree', lists.tree.length, { x, z }, 5)).toBe(false);
  });

  test('come in every source there is', () => {
    expect(BROWSE_SOURCES).toEqual(['tree', 'sapling', 'shrub', 'fern', 'grass']);
  });
});
