import { LEAFY, leafPlaces } from '@terrain/shared/world/leaf-places.ts';
import { describe, expect, it } from 'vitest';
import { drawnLeaves } from '../../scripts/leaves/drawn-leaves.ts';

/** How far a place may be from the middle of a bit of leaf, for a plant of size 1. */
const CLOSE = 0.4;

describe.each(LEAFY)('the places where a mouth finds leaves on a %s', (leafy) => {
  it.each(['high', 'low'] as const)('have leaves drawn at them on %s', (quality) => {
    const leaves = drawnLeaves(leafy, quality);
    const places = leafPlaces(leafy);
    expect(places.length).toBeGreaterThan(20);
    const bare = places.filter(
      ([x, y, z]) => !leaves.some(([u, v, w]) => Math.hypot(x - u, y - v, z - w) < CLOSE),
    );
    expect(bare).toEqual([]);
  });
});
