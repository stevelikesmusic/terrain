import { grassSquare } from '@terrain/shared/world/browse.ts';
import { plantsOf } from '@terrain/shared/world/plants.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, test } from 'vitest';
import { canBrowse, leavesAt } from './browse.ts';

const you = { x: 3.5, z: 3.5, heading: 0 };
const mouth = { metres: 1.5, top: 0.9 };

describe('grass and leaves on your device', () => {
  test('are in reach on the meadow, until what is there is eaten bare', () => {
    expect(canBrowse(you, mouth, new Map())).toBe(true);
    const bare = new Map<string, number>();
    for (let x = 0; x < 8; x++)
      for (let z = 0; z < 8; z++) bare.set(`grass ${grassSquare(x + 0.5, z + 0.5)}`, 0);
    expect(canBrowse(you, mouth, bare)).toBe(false);
  });

  test('your creature puts its head down for grass', () => {
    expect(leavesAt({ of: 'grass', at: grassSquare(you.x, you.z) }, you, mouth)).toBeUndefined();
  });

  test('and lifts it for leaves, no higher than it surely reaches, so that nothing drops', () => {
    const at = plantsOf(theValley(), 'tree').findIndex(({ shape }) => shape === 1);
    const point = leavesAt({ of: 'tree', at }, you, { metres: 2, top: 2.2 }) ?? { up: 0, z: 0 };
    expect(point.up).toBeGreaterThan(1);
    expect(point.up).toBeLessThan(2.2 * 0.8);
    expect(point.z).toBeGreaterThan(you.z);
  });
});
