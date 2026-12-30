import { plantsOf } from '@terrain/shared/world/plants.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, it } from 'vitest';
import { beyondMesh, beyondOf, distantWoods } from './distance.ts';
import counts from './plant-counts.json' with { type: 'json' };

const valley = theValley();
const { half, spacing } = valley;
const settings = counts.high.distance;
const beyond = beyondOf(valley, settings);
const trees = plantsOf(valley, 'tree');
const woods = distantWoods(valley, trees, settings);
const outside = ({ x, z }: { x: number; z: number }) => Math.max(Math.abs(x), Math.abs(z)) > half;

describe('the land beyond the edge', () => {
  const along = Array.from({ length: (2 * half) / spacing + 1 }, (_, i) => i * spacing - half);

  it('meets the valley at its edge, with no step between them', () => {
    for (const p of along)
      for (const [x, z] of [
        [p, -half],
        [p, half],
        [-half, p],
        [half, p],
      ] as const)
        expect(beyond.heightAt(x, z)).toBeCloseTo(valley.groundAt(x, z).height, 4);
  });

  it('rises into hills that close the view, and lets the river through them', () => {
    const far = half + settings.reach * 0.6;
    const hills = along.map((z) => beyond.heightAt(-far, z));
    expect(Math.min(...hills)).toBeGreaterThan(valley.groundAt(-half, 0).height - 10);
    expect(Math.max(...hills) - Math.min(...hills)).toBeGreaterThan(8);
    // The river runs on to the north and the south, below its own surface.
    for (const z of [-far, far]) expect(beyond.heightAt(40, z)).toBeLessThan(0);
  });

  it('is drawn without a gap along the edge, and reaches as far as it is said to', () => {
    const { positions } = beyondMesh(valley, beyond, settings);
    const corners = new Set<string>();
    let most = 0;
    for (let i = 0; i < positions.length; i += 3) {
      const [x = 0, z = 0] = [positions[i], positions[i + 2]];
      corners.add(`${x},${z}`);
      most = Math.max(most, Math.abs(x), Math.abs(z));
      // None of it lies over the valley.
      expect(Math.max(Math.abs(x), Math.abs(z))).toBeGreaterThanOrEqual(half);
    }
    for (const p of along) {
      expect(corners.has(`${p},${-half}`)).toBe(true);
      expect(corners.has(`${-half},${p}`)).toBe(true);
    }
    expect(most).toBe(half + settings.reach);
  });
});

describe('the woods seen from far off', () => {
  it('have a tree wherever the valley has one, so that coming near changes nothing', () => {
    const there = new Set(woods.map(({ x, z }) => `${x},${z}`));
    expect(trees.every(({ x, z }) => there.has(`${x},${z}`))).toBe(true);
    // And none in the valley besides, where players could walk to it.
    expect(woods.filter((tree) => !outside(tree))).toHaveLength(trees.length);
  });

  it('cover the land beyond the edge, and stay out of its river', () => {
    const past = woods.filter(outside);
    expect(past.length).toBeGreaterThan(trees.length);
    expect(past.filter(({ x, z }) => beyond.heightAt(x, z) < 0.5)).toEqual([]);
    expect(
      past.every(({ x, z }) => Math.max(Math.abs(x), Math.abs(z)) <= half + settings.reach),
    ).toBe(true);
  });

  it('stand on the ground, and are the same for everyone', () => {
    for (const { x, y, z } of woods.filter(outside))
      expect(y).toBeCloseTo(beyond.heightAt(x, z), 4);
    expect(distantWoods(valley, trees, settings)).toEqual(woods);
  });
});
