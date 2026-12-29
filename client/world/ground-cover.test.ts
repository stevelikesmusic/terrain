import type { Plant } from '@terrain/shared/world/plants.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, it } from 'vitest';
import { groundCover } from './ground-cover.ts';

const valley = theValley();
const tree = (x: number, z: number, size = 1): Plant => ({
  x,
  z,
  size,
  turn: 0,
  shape: 0,
  crown: 0,
  radius: 0.45 * size,
});
const path = [Array.from({ length: 41 }, (_, i) => ({ x: -100 + i, z: 60 }))];
const cover = groundCover(valley, path, [tree(-60, -60), tree(-40, -60), tree(-38, -60)]);
const dirt = (x: number, z: number) => cover.at(x, z).dirt;
const shade = (x: number, z: number) => cover.at(x, z).shade;

describe('what covers the ground', () => {
  it('is dirt along the middle of a path, and none a few steps off it', () => {
    expect(dirt(-80, 60)).toBe(1);
    expect(dirt(-80, 63)).toBe(0);
    expect(dirt(-20, 60)).toBe(0);
  });

  it('changes from dirt to grass without a hard edge', () => {
    expect(dirt(-80, 61)).toBeGreaterThan(0);
    expect(dirt(-80, 61)).toBeLessThan(1);
  });

  it('has no path under water, where the river runs', () => {
    const across = [Array.from({ length: 81 }, (_, i) => ({ x: i, z: 0 }))];
    expect(groundCover(valley, across, []).at(40, 0).dirt).toBe(0);
  });

  it('is shaded under a tree, most near its trunk, and open ground is not', () => {
    expect(shade(-60, -60)).toBeGreaterThan(0.4);
    expect(shade(-58, -60)).toBeGreaterThan(0);
    expect(shade(-58, -60)).toBeLessThan(shade(-60, -60));
    expect(shade(-52, -60)).toBe(0);
  });

  it('is darker where crowns overlap, but never black', () => {
    expect(shade(-39, -60)).toBeGreaterThan(shade(-59, -60));
    expect(shade(-39, -60)).toBeLessThan(0.8);
  });

  it('is shaded further out under a tree with a wide crown', () => {
    const wide = groundCover(valley, [], [{ ...tree(-60, -60), crown: 2 }]);
    expect(shade(-55, -60)).toBe(0);
    expect(wide.at(-55, -60).shade).toBeGreaterThan(0);
  });
});
