import { describe, expect, it } from 'vitest';
import { shadowCentre } from './shadow-place.ts';

const TEXEL = 0.05;
const toLight = { x: 0.6, y: 0.64, z: 0.48 };
/** Where a place falls across the picture the light takes, in its own pixels. */
const across = (p: { x: number; z: number }) =>
  (0.48 * p.x - 0.6 * p.z) / Math.hypot(0.6, 0.48) / TEXEL;

describe('where the shadows are drawn from', () => {
  it('stays within a pixel or so of your creature', () => {
    for (const x of [0.013, 7.77, -123.4]) {
      const centre = shadowCentre({ x, y: 3.2, z: 41.7 }, toLight, TEXEL);
      expect(Math.hypot(centre.x - x, centre.y - 3.2, centre.z - 41.7)).toBeLessThan(2 * TEXEL);
    }
  });

  it('moves only by whole pixels, so that the edges of shadows do not crawl as you walk', () => {
    const at = (x: number) => shadowCentre({ x, y: 0, z: 0 }, toLight, TEXEL);
    for (let step = 1; step < 40; step++) {
      const moved = across(at(step * 0.013)) - across(at(0));
      expect(Math.abs(moved - Math.round(moved))).toBeLessThan(1e-6);
    }
  });

  it('is found also with the light straight above', () => {
    const centre = shadowCentre({ x: 3, y: 0, z: 4 }, { x: 0, y: 1, z: 0 }, TEXEL);
    expect(Math.hypot(centre.x - 3, centre.z - 4)).toBeLessThan(2 * TEXEL);
  });
});
