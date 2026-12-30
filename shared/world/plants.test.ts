import { describe, expect, it } from 'vitest';
import { type PlantKind, plantIn, plantsOf } from './plants.ts';
import map from './valley.json' with { type: 'json' };
import { buildValley, theValley, type Zone } from './valley.ts';

const valley = theValley();
const trees = plantsOf(valley, 'tree');
const shrubs = plantsOf(valley, 'shrub');
const ferns = plantsOf(valley, 'fern');
const KINDS: [PlantKind, typeof trees][] = [
  ['fern', ferns],
  ['tree', trees],
  ['shrub', shrubs],
];

/** Plants for each hectare of each zone, counted over the whole valley. */
function thickness(plants: typeof trees) {
  const ground: Record<Zone, number> = {
    'deep water': 0,
    riverbank: 0,
    'forest floor': 0,
    ridge: 0,
  };
  const grown = { ...ground };
  for (let x = -249; x < 250; x += 4)
    for (let z = -249; z < 250; z += 4) ground[valley.zoneAt(x, z)] += 16 / 10_000;
  for (const { x, z } of plants) grown[valley.zoneAt(x, z)] += 1;
  return (zone: Zone) => grown[zone] / ground[zone];
}

describe.each(KINDS)('where the %ss stand', (kind, plants) => {
  const { fromWater, gap } = map.plants[kind];

  it('is the same for everyone', () => {
    expect(plantsOf(buildValley(), kind)).toEqual(plants);
  });

  it('is never in water, or close beside it', () => {
    const wet = plants.filter(({ x, z }) =>
      [
        [0, 0],
        [fromWater, 0],
        [-fromWater, 0],
        [0, fromWater],
        [0, -fromWater],
      ].some(([east = 0, south = 0]) => valley.waterAt(x + east, z + south) !== undefined),
    );
    expect(wet).toEqual([]);
  });

  it('leaves the clearing where players start', () => {
    const radius = map.plants.clearing;
    const nearest = Math.min(...plants.map((p) => Math.hypot(p.x, p.z)));
    expect(nearest).toBeGreaterThanOrEqual(radius);
    // Not much more than the clearing: the forest starts at its edge.
    expect(nearest).toBeLessThan(radius + 8);
  });

  it('keeps each clear of the others', () => {
    let closest = Number.POSITIVE_INFINITY;
    for (const [i, a] of plants.entries())
      for (const b of plants.slice(i + 1))
        closest = Math.min(closest, Math.hypot(a.x - b.x, a.z - b.z));
    expect(closest).toBeGreaterThanOrEqual(gap);
  });

  it('is thick on the forest floor, open by the river and sparse on the ridge', () => {
    const perHectare = thickness(plants);
    expect(perHectare('forest floor')).toBeGreaterThan(3 * perHectare('riverbank'));
    expect(perHectare('forest floor')).toBeGreaterThan(3 * perHectare('ridge'));
    expect(perHectare('riverbank')).toBeGreaterThan(0);
    expect(perHectare('ridge')).toBeGreaterThan(0);
    expect(perHectare('deep water')).toBe(0);
  });

  it('stays inside the valley', () => {
    expect(plants.every((p) => Math.abs(p.x) < valley.half && Math.abs(p.z) < valley.half)).toBe(
      true,
    );
  });

  it('gives each its own size, turn and one of two shapes', () => {
    const { smallest, largest } = map.plants[kind];
    const sizes = plants.map((p) => p.size);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(smallest);
    expect(Math.min(...sizes)).toBeLessThan(smallest + 0.05);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(largest);
    expect(Math.max(...sizes)).toBeGreaterThan(largest - 0.05);
    const turns = plants.map((p) => p.turn);
    expect(Math.min(...turns)).toBeLessThan(0.05);
    expect(Math.max(...turns)).toBeGreaterThan(0.95);
    const second = plants.filter((p) => p.shape === 1).length / plants.length;
    expect(second).toBeGreaterThan(0.4);
    expect(second).toBeLessThan(0.6);
    expect(plants.every((p) => p.shape === 0 || p.shape === 1)).toBe(true);
  });
});

describe('trunks', () => {
  it('are as thick as the tree is large', () => {
    expect(trees.every((t) => t.radius === map.plants.tree.trunk * t.size)).toBe(true);
  });

  it('leave room between them for a creature, and never reach the water', () => {
    const { gap, trunk, largest, fromWater } = map.plants.tree;
    expect(gap - 2 * trunk * largest).toBeGreaterThan(1.5);
    expect(trunk * largest).toBeLessThan(fromWater);
  });
});

describe('the crowns', () => {
  const share = (crown: number) => trees.filter((t) => t.crown === crown).length / trees.length;

  it('come in four shapes, none of them rare', () => {
    for (const crown of [0, 1, 2, 3]) expect(share(crown)).toBeGreaterThan(0.15);
    expect([0, 1, 2, 3].reduce((all, crown) => all + share(crown), 0)).toBe(1);
  });

  // Low has only two models of tree, which it goes on picking by the shape.
  it('are each a kind of the shape a tree already had', () => {
    expect(trees.every((t) => t.crown % 2 === t.shape)).toBe(true);
  });
});

describe('the layout', () => {
  // Trunks will stop creatures, so they stay put until the map is meant to change.
  it.each([
    ['tree', 1449, 10, 18, [-157.76472, -83.47771, 0.98972, 0.26188, 1]],
    ['shrub', 1476, 27, 20, [-27.8615, -86.10887, 1.27905, 0.15808, 0]],
    ['fern', 3972, 85, 41, [92.34857, -82.78364, 1.00171, 0.73974, 0]],
  ] as const)('keeps each %s where it was', (kind, count, column, row, was) => {
    expect(plantsOf(valley, kind)).toHaveLength(count);
    const plant = plantIn(valley, kind, column, row);
    const is = [plant?.x, plant?.z, plant?.size, plant?.turn, plant?.shape];
    for (const [i, value] of was.entries()) expect(is[i]).toBeCloseTo(value, 4);
  });
});
