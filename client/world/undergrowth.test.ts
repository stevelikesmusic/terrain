import { plantsOf } from '@terrain/shared/world/plants.ts';
import { theValley, type Zone } from '@terrain/shared/world/valley.ts';
import { describe, expect, it } from 'vitest';
import { groundCover } from './ground-cover.ts';
import { pathsOf } from '@terrain/shared/world/paths.ts';
import counts from './plant-counts.json' with { type: 'json' };
import { type Sprig, undergrowthOf } from './undergrowth.ts';

const valley = theValley();
const trees = plantsOf(valley, 'tree');
const cover = groundCover(valley, pathsOf(valley, trees), trees);
const { open, kinds: undergrowth } = counts.high.undergrowth;
const grow = () => undergrowthOf(valley, undergrowth, { open, trees, dirtAt: cover.at });
const grown = grow();
const KINDS = Object.entries(grown) as [keyof typeof undergrowth, Sprig[]][];

/** How far, on average, each is from its nearest neighbour. */
function neighbourly(plants: readonly Sprig[]) {
  const side = 8;
  const squares = new Map<string, Sprig[]>();
  const key = (x: number, z: number) => `${Math.floor(x / side)},${Math.floor(z / side)}`;
  for (const p of plants) squares.set(key(p.x, p.z), [...(squares.get(key(p.x, p.z)) ?? []), p]);
  const nearest = plants.map((p) => {
    let best = side;
    for (const dx of [-side, 0, side])
      for (const dz of [-side, 0, side])
        for (const q of squares.get(key(p.x + dx, p.z + dz)) ?? [])
          if (q !== p) best = Math.min(best, Math.hypot(p.x - q.x, p.z - q.z));
    return best;
  });
  return nearest.reduce((sum, d) => sum + d, 0) / plants.length;
}

describe.each(KINDS)('the %s', (kind, plants) => {
  it('grow in groups, and not evenly spread', () => {
    // Scattered evenly and at random, each would be this far from the next.
    const ground = (valley.half * 2) ** 2;
    const evenly = 0.5 * Math.sqrt(ground / plants.length);
    expect(neighbourly(plants)).toBeLessThan(0.5 * evenly);
  });

  it('never grow on a path, in water or out of a trunk', () => {
    const wrong = plants.filter(
      ({ x, z }) =>
        cover.at(x, z).dirt > 0 ||
        valley.waterAt(x, z) !== undefined ||
        trees.some((t) => Math.hypot(x - t.x, z - t.z) < t.radius),
    );
    expect(wrong).toEqual([]);
  });

  it('can be seen from where players start, without growing under their feet', () => {
    const away = plants.map(({ x, z }) => Math.hypot(x, z));
    expect(away.filter((d) => d < 25).length).toBeGreaterThan(0);
    expect(Math.min(...away)).toBeGreaterThanOrEqual(open);
  });

  it('stay inside the valley, each between the smallest and the largest of its kind', () => {
    const [smallest = 0, largest = 0] = undergrowth[kind].size;
    expect(
      plants.every(
        (p) =>
          Math.abs(p.x) < valley.half &&
          Math.abs(p.z) < valley.half &&
          p.size >= smallest &&
          p.size <= largest,
      ),
    ).toBe(true);
  });
});

it('grows the same for everyone', () => {
  expect(grow()).toEqual(grown);
});

describe.each(['bushes', 'saplings'] as const)('the forest between the trunks: %s', (kind) => {
  const perHectare = (zone: Zone) => {
    let [ground, plants] = [0, 0];
    for (let x = -248; x < 250; x += 4)
      for (let z = -248; z < 250; z += 4) if (valley.zoneAt(x, z) === zone) ground += 16 / 10_000;
    for (const { x, z } of grown[kind]) if (valley.zoneAt(x, z) === zone) plants += 1;
    return plants / ground;
  };

  it('close in the forest floor, and leave the river and the ridge open', () => {
    expect(perHectare('forest floor')).toBeGreaterThan(3 * perHectare('riverbank'));
    expect(perHectare('forest floor')).toBeGreaterThan(3 * perHectare('ridge'));
  });

  it('do not hang over the water', () => {
    // A bush's model is this wide from its middle, and a sapling's, a tree in small.
    const reach = kind === 'bushes' ? 1.6 : 4.5;
    const over = grown[kind].filter(({ x, z, size }) =>
      [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([east = 0, south = 0]) =>
        // As far as the leaves of one reach from its middle.
        valley.waterAt(x + east * size * reach, z + south * size * reach),
      ),
    );
    expect(over).toEqual([]);
  });

  it('are many enough on the forest floor that some are always close by', () => {
    expect(perHectare('forest floor')).toBeGreaterThan(80);
  });
});
