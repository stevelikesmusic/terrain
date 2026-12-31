import { describe, expect, test } from 'vitest';
import { boughs } from './boughs.ts';
import { leafyPlant } from './browse.ts';
import { plantsOf } from './plants.ts';
import { saplingsOf } from './saplings.ts';
import { theValley } from './valley.ts';

describe('a plant with leaves, as it is drawn', () => {
  test('is the model of its own kind and shape', () => {
    const trees = plantsOf(theValley(), 'tree');
    const saplings = saplingsOf(theValley());
    for (let at = 0; at < 40; at++) {
      expect(leafyPlant('tree', at)?.kind).toBe(`tree${trees[at]?.crown}`);
      expect(leafyPlant('sapling', at)?.kind).toBe(`sapling${saplings[at]?.shape}`);
    }
    expect(leafyPlant('shrub', 0)?.kind).toBe('shrub');
    expect(leafyPlant('fern', 0)?.kind).toBe('fern');
  });

  test('a low branch grows out from its trunk, its leaves as high as they are said to be', () => {
    const trees = plantsOf(theValley(), 'tree');
    for (const bough of boughs()) {
      const trunk = trees[bough.at] as (typeof trees)[number];
      const [east, south] = [bough.x - trunk.x, bough.z - trunk.z];
      const far = Math.hypot(east, south);
      // Its model grows along x, which a turn takes to here.
      expect(Math.cos(bough.turn)).toBeCloseTo(east / far);
      expect(-Math.sin(bough.turn)).toBeCloseTo(south / far);
      expect(bough.lift).toBe(bough.low);
    }
  });
});
