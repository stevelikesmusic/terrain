import { describe, expect, it } from 'vitest';
import { pathsOf } from './paths.ts';
import { plantsOf } from './plants.ts';
import { theValley } from './valley.ts';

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

// A table of what the map has now, and not a rule of play: a wanted change of the map changes it. It is here because
// what is laid round the paths moves with them, and nobody would notice if they moved by accident.
it('the paths lie where the map has them: a wanted change of the map changes this table', () => {
  const known = [
    // Where each starts.
    [0, 0, 5.08, -200.04],
    [1, 0, 11.7, 1.12],
    [2, 0, 12.58, -20.72],
    // As they sway, and where the last one ends.
    [0, 90, 1.86, -128.33],
    [1, 90, -36.91, 49.97],
    [2, 20, 1.53, -30.96],
    [2, 253, -118.19, -156.27],
    // A bend round a trunk: its middle, half way out, and near its end.
    [1, 54, -21.77, 26.23],
    [1, 57, -23.02, 28.53],
    [1, 60, -23.05, 31.66],
  ] as const;
  for (const [path, step, x, z] of known) {
    expect(paths[path]?.[step]?.x).toBeCloseTo(x, 2);
    expect(paths[path]?.[step]?.z).toBeCloseTo(z, 2);
  }
});

describe('a trunk that stands in the way of a path', () => {
  const RADIUS = 0.6;
  const [open = []] = pathsOf(valley, []);
  /** Far enough from the start of the path that there is path to both sides. */
  const AT = 100;
  const step = open[AT] as (typeof open)[0];
  const [before, after] = [open[AT - 1] as typeof step, open[AT + 1] as typeof step];
  const along = Math.hypot(after.x - before.x, after.z - before.z);
  /** Straight out from the path at that step. */
  const out = { x: -(after.z - before.z) / along, z: (after.x - before.x) / along };
  const trunkAt = (aside: number) => ({
    ...(trees[0] as (typeof trees)[0]),
    x: step.x + out.x * aside,
    z: step.z + out.z * aside,
    radius: RADIUS,
  });
  const around = (aside: number) => pathsOf(valley, [trunkAt(aside)])[0] ?? [];
  const sideOf = (p: typeof step, aside: number) =>
    Math.sign((p.x - trunkAt(aside).x) * out.x + (p.z - trunkAt(aside).z) * out.z);

  it.each([0.5, -0.5])('is passed on the side the path was already on (%f m aside)', (aside) => {
    const bent = around(aside);
    const trunk = trunkAt(aside);
    for (const p of bent)
      expect(Math.hypot(p.x - trunk.x, p.z - trunk.z)).toBeGreaterThan(RADIUS + 0.8);
    expect(sideOf(bent[AT] as typeof step, aside)).toBe(-Math.sign(aside));
  });

  it('bends the path gently, and only near it', () => {
    const bent = around(0.5);
    const moved = bent.map((p, i) => Math.hypot(p.x - (open[i]?.x ?? 0), p.z - (open[i]?.z ?? 0)));
    // It eases into the bend and out of it, with no corner.
    for (const [i, far] of moved.slice(1).entries())
      expect(Math.abs(far - (moved[i] as number))).toBeLessThan(0.4);
    expect(moved.filter((far) => far > 0.05).length).toBeGreaterThan(6);
    expect(Math.max(...moved.slice(0, AT - 10), ...moved.slice(AT + 10))).toBe(0);
  });

  it('that is well clear of the path leaves it as it was', () => {
    expect(around(4)).toEqual(open);
  });
});

it('are trodden in even steps, none on top of another', () => {
  for (const path of pathsOf(valley, []))
    for (const [i, p] of path.slice(1).entries()) {
      const apart = Math.hypot(p.x - (path[i]?.x ?? 0), p.z - (path[i]?.z ?? 0));
      expect(apart).toBeGreaterThan(0.3);
      expect(apart).toBeLessThan(2);
    }
});
