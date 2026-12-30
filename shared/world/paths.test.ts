import { plantsOf } from '@terrain/shared/world/plants.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, it } from 'vitest';
import { pathsOf } from './paths.ts';

const valley = theValley();
const trees = plantsOf(valley, 'tree');
const paths = pathsOf(valley, trees);
const points = paths.flat();

const lengthOf = (steps: typeof points) =>
  steps.reduce(
    (sum, p, i) => sum + Math.hypot(p.x - (steps[i - 1] ?? p).x, p.z - (steps[i - 1] ?? p).z),
    0,
  );

describe('the dirt paths', () => {
  it('can be followed from one end to the other, without a gap', () => {
    for (const path of paths)
      for (const [i, p] of path.slice(1).entries())
        expect(Math.hypot(p.x - (path[i]?.x ?? 0), p.z - (path[i]?.z ?? 0))).toBeLessThan(2.5);
  });

  it('pass close by where players start', () => {
    expect(Math.min(...points.map((p) => Math.hypot(p.x, p.z)))).toBeLessThan(8);
  });

  it('wind through the forest, and along the river', () => {
    const inZone = (zone: string) =>
      paths.map((path) => lengthOf(path.filter((p) => valley.zoneAt(p.x, p.z) === zone)));
    expect(Math.max(...inZone('forest floor'))).toBeGreaterThan(150);
    expect(Math.max(...inZone('riverbank'))).toBeGreaterThan(200);
    for (const path of paths) {
      const [first, last] = [path[0] ?? { x: 0, z: 0 }, path.at(-1) ?? { x: 0, z: 0 }];
      // Longer than the straight way there, as a path trodden by feet is.
      expect(lengthOf(path)).toBeGreaterThan(1.08 * Math.hypot(last.x - first.x, last.z - first.z));
    }
  });

  it('go round the trees, leaving room to walk past each trunk', () => {
    const tight = points.filter((p) =>
      trees.some((t) => Math.hypot(p.x - t.x, p.z - t.z) < t.radius + 0.7),
    );
    expect(tight).toEqual([]);
  });

  it('keep to dry ground, but for where they ford the stream', () => {
    const wet = points.filter((p) => valley.waterAt(p.x, p.z));
    // The stream is 6 metres across.
    expect(lengthOf(wet)).toBeLessThan(30);
    expect(wet.every((p) => (valley.waterAt(p.x, p.z)?.depth ?? 0) < 0.8)).toBe(true);
  });
});
