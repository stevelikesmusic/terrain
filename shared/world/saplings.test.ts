import { describe, expect, it } from 'vitest';
import tuningFile from '../tuning/tuning.json' with { type: 'json' };
import { pathsOf } from './paths.ts';
import { plantsOf } from './plants.ts';
import { saplingsOf } from './saplings.ts';
import map from './valley.json' with { type: 'json' };
import { buildValley, theValley, type Zone } from './valley.ts';

const valley = theValley();
const trees = plantsOf(valley, 'tree');
const saplings = saplingsOf(valley);
/** The widest creature the tuning could ever allow, so that no later change of it can trap anyone. */
const widest = tuningFile.trunks.mostRoomMetres.max;

type Thing = { x: number; z: number; stops: number };
const thick: Thing[] = [
  ...trees.map(({ x, z, size }) => ({ x, z, stops: map.plants.tree.stops * size })),
  ...saplings.map(({ x, z, radius }) => ({ x, z, stops: radius })),
];

// A table of what the map has now, and not a rule of play: a wanted change of the map changes it. It is here because
// a sapling stops creatures, so if the woods moved by accident, saved creatures would wake elsewhere and nobody would
// notice.
it('the woods stand where they always have: a wanted change of the map changes this table', () => {
  expect(saplings).toHaveLength(2866);
  for (const [i, x, z, size, shape] of [
    [0, -131.96, -243.0, 0.262, 1],
    [1, -132.33, -239.92, 0.385, 1],
    [701, 133.03, -133.28, 0.43, 1],
    [1400, 234.36, -17.76, 0.276, 1],
    [2100, 140.31, 112.7, 0.328, 1],
    [2865, 245.97, 244.19, 0.275, 0],
  ] as const) {
    expect(saplings[i]?.x).toBeCloseTo(x, 2);
    expect(saplings[i]?.z).toBeCloseTo(z, 2);
    expect(saplings[i]?.size).toBeCloseTo(size, 3);
    expect(saplings[i]?.shape).toBe(shape);
  }
});

it('grow the same for everyone', () => {
  // A valley built anew, as on another device, so that nothing worked out before is used again.
  expect(saplingsOf(buildValley())).toEqual(saplings);
});

it('are worked out once for a valley, so that opening the game does not wait for them twice', () => {
  expect(saplingsOf(valley)).toBe(saplings);
});

it('leave room for the widest creature between any two of them, and between each and every tree', () => {
  for (const sapling of saplings)
    for (const other of thick) {
      if (other.x === sapling.x && other.z === sapling.z) continue;
      if (Math.abs(other.x - sapling.x) > 5 || Math.abs(other.z - sapling.z) > 5) continue;
      const between =
        Math.hypot(sapling.x - other.x, sapling.z - other.z) - sapling.radius - other.stops;
      expect(between).toBeGreaterThan(2 * widest + 0.2);
    }
});

it('leave room for the widest creature between each of them and the water', () => {
  for (const { x, z, radius } of saplings)
    for (let turn = 0; turn < 32; turn++) {
      const [east, south] = [
        Math.sin((turn / 32) * 2 * Math.PI),
        Math.cos((turn / 32) * 2 * Math.PI),
      ];
      for (const gap of [0, 1.2, 2 * widest + 0.1]) {
        const far = radius + gap;
        expect(valley.waterAt(x + east * far, z + south * far)).toBeUndefined();
      }
    }
});

it('never grow on a path', () => {
  const steps = pathsOf(valley, trees).flat();
  const nearest = saplings.map(({ x, z }) =>
    steps.reduce((best, step) => Math.min(best, Math.hypot(step.x - x, step.z - z)), Infinity),
  );
  expect(Math.min(...nearest)).toBeGreaterThan(1.5);
});

it('keep their leaves from hanging over the water', () => {
  for (const { x, z, size } of saplings)
    for (const [east = 0, south = 0] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      expect(valley.waterAt(x + east * size * 4.5, z + south * size * 4.5)).toBeUndefined();
});

it('stay inside the valley', () => {
  expect(saplings.every(({ x, z }) => Math.max(Math.abs(x), Math.abs(z)) < valley.half)).toBe(true);
});

it('leave where players start clear', () => {
  expect(Math.min(...saplings.map(({ x, z }) => Math.hypot(x, z)))).toBeGreaterThanOrEqual(
    map.plants.clearing,
  );
});

it('stop creatures with a thin stem, as thick as the sapling is large', () => {
  const { smallest, largest, stops } = map.plants.sapling;
  for (const { size, radius } of saplings) {
    expect(size).toBeGreaterThanOrEqual(smallest);
    expect(size).toBeLessThanOrEqual(largest);
    expect(radius).toBe(stops * size);
  }
});

describe('the forest between the trunks', () => {
  const perHectare = (zone: Zone) => {
    let [ground, plants] = [0, 0];
    for (let x = -248; x < 250; x += 4)
      for (let z = -248; z < 250; z += 4) if (valley.zoneAt(x, z) === zone) ground += 16 / 10_000;
    for (const { x, z } of saplings) if (valley.zoneAt(x, z) === zone) plants += 1;
    return plants / ground;
  };

  it('closes in on the forest floor, and leaves the river and the ridge open', () => {
    expect(perHectare('forest floor')).toBeGreaterThan(3 * perHectare('riverbank'));
    expect(perHectare('forest floor')).toBeGreaterThan(3 * perHectare('ridge'));
  });

  it('has enough saplings that some are always close by', () => {
    expect(perHectare('forest floor')).toBeGreaterThan(50);
  });

  it('has them standing in groups, and not evenly spread', () => {
    const near = saplings.filter((one) =>
      saplings.some((other) => other !== one && Math.hypot(one.x - other.x, one.z - other.z) < 5),
    );
    expect(near.length / saplings.length).toBeGreaterThan(0.7);
  });
});

it('grow right up to the paths, on both sides of them', () => {
  const steps = pathsOf(valley, trees).flat();
  const beside = saplings.filter(({ x, z }) =>
    steps.some((step) => Math.hypot(step.x - x, step.z - z) < 3),
  );
  expect(beside.length).toBeGreaterThan(20);
});

it('grow close round where players start, on every side but the river', () => {
  const { clearing } = map.plants;
  // Straight west of the start, and straight north and south of it, not far past the clearing.
  for (const [aside, along, side] of [
    ['z', 'x', -1],
    ['x', 'z', 1],
    ['x', 'z', -1],
  ] as const)
    expect(
      saplings.some(
        (one) =>
          Math.abs(one[aside]) < clearing && side * one[along] > 0 && Math.abs(one[along]) < 60,
      ),
    ).toBe(true);
});

it('come in both of their looks', () => {
  const second = saplings.filter(({ shape }) => shape === 1).length / saplings.length;
  expect(second).toBeGreaterThan(0.3);
  expect(second).toBeLessThan(0.7);
});
