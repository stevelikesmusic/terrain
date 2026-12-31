import { boughs } from '@terrain/shared/world/boughs.ts';
import { type LeafyPlant, leafyPlant } from '@terrain/shared/world/browse.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { grassSquare } from '@terrain/shared/world/grass-squares.ts';
import { describe, expect, test } from 'vitest';
import { canBrowse, leavesAt } from './browse.ts';

const you = { x: 3.5, z: 3.5, heading: 0 };
const eats = { metres: 1.5, top: 0.9, ahead: 0.5 };

describe('grass and leaves on your device', () => {
  test('are in reach on the meadow, until what is there is eaten bare', () => {
    expect(canBrowse(you, eats, new Map())).toBe(true);
    const bare = new Map<string, number>();
    for (let x = 0; x < 8; x++)
      for (let z = 0; z < 8; z++) bare.set(`grass ${grassSquare(x + 0.5, z + 0.5)}`, 0);
    expect(canBrowse(you, eats, bare)).toBe(false);
  });

  test('your creature puts its head down for grass', () => {
    expect(leavesAt({ of: 'grass', at: grassSquare(you.x, you.z) }, you, eats)).toBeUndefined();
  });

  /** A creature that looks along +z, with its mouth this far ahead of it, in front of this leaf. */
  const mouth = { ahead: 0.5, top: 2.2 };
  const before = (x: number, z: number) => ({ x, z: z - mouth.ahead, heading: 0 });

  test('and takes it to a leaf of the plant, which never drops', () => {
    const at = 3;
    const sapling = leafyPlant('sapling', at) as LeafyPlant;
    const point = leavesAt({ of: 'sapling', at }, before(sapling.x, sapling.z), mouth);
    expect(point?.stays).toBe(true);
    expect(point?.up).toBeGreaterThanOrEqual(sapling.low);
    expect(Math.hypot((point?.x ?? 0) - sapling.x, (point?.z ?? 0) - sapling.z)).toBeLessThan(
      sapling.size * 5,
    );
  });

  test('or to the bunch at a low branch, when it stands at one', () => {
    // On level ground, so that a branch is as high here as at its own tree.
    const level = boughs().filter(({ x, z }) => {
      const { slope } = theValley().groundAt(x, z);
      return Math.hypot(slope.x, slope.z) < 0.08;
    });
    for (const bough of level.slice(0, 8)) {
      const facing = {
        x: bough.x + bough.way.x * mouth.ahead,
        z: bough.z + bough.way.z * mouth.ahead,
        heading: Math.atan2(-bough.way.x, -bough.way.z),
      };
      const point = leavesAt({ of: 'tree', at: bough.at }, facing, mouth);
      expect(Math.hypot((point?.x ?? 0) - bough.x, (point?.z ?? 0) - bough.z)).toBeLessThan(1);
      expect(point?.up).toBeLessThan(bough.low + 1.2);
    }
  });
});
