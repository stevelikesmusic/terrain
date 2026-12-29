import { describe, expect, test } from 'vitest';
import { type Ground, valley, type Zone } from './valley.ts';

const { half, groundAt, waterAt, zoneAt } = valley;
const depthAt = (x: number, z: number) => waterAt(x, z)?.depth ?? 0;
const every = (step: number) =>
  Array.from({ length: Math.floor((half * 2) / step) + 1 }, (_, i) => -half + i * step);
const places = every(5).flatMap((x) => every(5).map((z) => [x, z] as const));
const mean = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0) / numbers.length;
/** The average height along a line from north to south. */
const across = (x: number) => mean(every(5).map((z) => groundAt(x, z).height));

/**
 * The server and every device build the ground from the same file. This comes first because mutation testing stops
 * at the first failure, and this notices any change of height at once, sparing the slower sweeps below.
 */
test('changing the shape, water or zones of the valley needs a new map version', () => {
  let sum = 0;
  const count = (value: number) => {
    sum = (Math.imul(sum, 31) + value) | 0;
  };
  const zones: Zone[] = ['deep water', 'riverbank', 'forest floor', 'ridge'];
  const { half, spacing, heights, waterAt, zoneAt } = valley;
  for (const height of heights) count(Math.round(height * 100));
  for (let z = -half; z <= half; z += spacing)
    for (let x = -half; x <= half; x += spacing) {
      count(Math.round((waterAt(x, z)?.level ?? -1) * 100));
      count(zones.indexOf(zoneAt(x, z)));
    }
  expect([valley.version, sum]).toEqual([1, -913239579]);
});

describe('the shape of the valley', () => {
  test('is 500 metres across', () => {
    expect(half).toBe(250);
  });

  test('has a ridge about 70 metres high in the west, and forest sloping down to the river', () => {
    expect(across(-230)).toBeGreaterThan(62);
    expect(across(-230)).toBeLessThan(78);
    const down = [-230, -170, -110, -50].map(across);
    expect(down).toEqual([...down].sort((a, b) => b - a));
    expect(across(-50)).toBeGreaterThan(across(40));
    expect(across(150)).toBeGreaterThan(across(40));
  });

  test('has no ground too steep to walk up', () => {
    let steepest = 0;
    // Both triangles of every square of the grid.
    for (const x of every(valley.spacing))
      for (const z of every(valley.spacing))
        for (const inside of [0.25, 0.75].map((share) => share * valley.spacing)) {
          const { slope } = groundAt(x + inside, z + inside);
          steepest = Math.max(steepest, Math.sqrt(slope.x ** 2 + slope.z ** 2));
        }
    expect(steepest).toBeLessThan(1);
  });

  test('goes on flat beyond its edges', () => {
    expect(groundAt(-half - 40, 7).height).toBe(groundAt(-half, 7).height);
    expect(groundAt(9, half + 40).height).toBe(groundAt(9, half).height);
  });
});

describe('the ground between the points of the map', () => {
  /** Across each square of the grid, the ground is two flat triangles, which is how it is drawn too. */
  test('is flat triangles that meet at the corners', () => {
    const { spacing } = valley;
    for (const [x, z] of [
      [-102, 32],
      [12, -8],
      [200, 118],
    ] as const) {
      /** Heights at shares of the way across one square. */
      const at = (s: number, t: number) => groundAt(x + s * spacing, z + t * spacing).height;
      const [northWest, northEast, southWest, southEast] = [at(0, 0), at(1, 0), at(0, 1), at(1, 1)];
      expect(at(0.5, 0.5)).toBeCloseTo((northEast + southWest) / 2, 5);
      expect(at(0.25, 0.25)).toBeCloseTo((2 * northWest + northEast + southWest) / 4, 5);
      expect(at(0.75, 0.75)).toBeCloseTo((2 * southEast + northEast + southWest) / 4, 5);
      expect(at(0.75, 0.5)).toBeCloseTo((southEast + 2 * northEast + southWest) / 4, 5);
    }
  });

  test('gives the line between two triangles to the north-western one', () => {
    expect(groundAt(-101, 33).slope).toEqual(groundAt(-101.5, 32.5).slope);
  });

  test('has the slope of the triangle underfoot', () => {
    const upper = groundAt(-101.3, 33.8);
    expect(groundAt(-101.29, 33.8).height - upper.height).toBeCloseTo(upper.slope.x * 0.01, 5);
    expect(groundAt(-101.3, 33.81).height - upper.height).toBeCloseTo(upper.slope.z * 0.01, 5);

    const { height, slope }: Ground = groundAt(-101.7, 33.2);
    expect(groundAt(-101.69, 33.2).height - height).toBeCloseTo(slope.x * 0.01, 5);
    expect(groundAt(-101.7, 33.21).height - height).toBeCloseTo(slope.z * 0.01, 5);
  });
});

describe('water', () => {
  /** The stretches of water met going west to east, as their widths in metres. */
  const widths = (z: number) => {
    const found: number[] = [];
    for (let x = -20, run = 0; x <= 110; x++) {
      if (depthAt(x, z) > 0) run++;
      else if (run) {
        found.push(run);
        run = 0;
      }
    }
    return found;
  };

  test('a river about 40 metres wide runs the whole length of the valley', () => {
    for (const z of every(25)) {
      const widest = Math.max(...widths(z));
      expect(widest).toBeGreaterThan(33);
      expect(widest).toBeLessThan(48);
    }
  });

  test('with a deep pool in the south', () => {
    const deepest = (z: number) => Math.max(...every(1).map((x) => depthAt(x, z)));
    expect(deepest(-120)).toBeGreaterThan(1.5);
    expect(deepest(150)).toBeGreaterThan(deepest(-120) + 2);
  });

  test('a spring on the ridge feeds a stream that runs down into the river', () => {
    const { points } = valley.stream;
    expect(points[0]?.level).toBeGreaterThan(40);
    expect(points.at(-1)?.level).toBe(0);
    let last = Number.POSITIVE_INFINITY;
    for (const [i, to] of points.entries()) {
      const from = points[i - 1];
      if (!from) continue;
      for (let part = 0; part <= 1; part += 0.02) {
        const water = waterAt(from.x + (to.x - from.x) * part, from.z + (to.z - from.z) * part);
        expect(water?.depth).toBeGreaterThan(0);
        expect(water?.level).toBeLessThanOrEqual(last + 1e-9);
        last = water?.level ?? last;
      }
    }
  });

  test('is never reported where there is none to stand in', () => {
    for (const x of every(0.5).filter((x) => x > -155 && x < 70))
      for (let z = -140; z < 20; z += 0.5) {
        const water = waterAt(x, z);
        if (water) expect(water.depth).toBeGreaterThan(0);
      }
  });

  test('the stream has no steps in its surface, even round its bends', () => {
    let biggest = 0;
    const level = (x: number, z: number) => waterAt(x, z)?.level;
    // From the spring to where the river begins.
    for (let x = -152; x < 18; x += 0.25)
      for (let z = -140; z < 20; z += 0.25) {
        const here = level(x, z);
        if (here === undefined) continue;
        for (const beside of [level(x + 0.25, z), level(x, z + 0.25)])
          if (beside !== undefined) biggest = Math.max(biggest, Math.abs(beside - here));
      }
    expect(biggest).toBeLessThan(0.12);
  });

  test('a pond is shallow all over', () => {
    for (const { x, z } of valley.ponds)
      for (let u = -12; u <= 12; u += 0.5)
        for (let w = -12; w <= 12; w += 0.5)
          expect(waterAt(x + u, z + w)?.depth ?? 0).toBeLessThan(1.15);
  });

  test('there is water within 110 metres of everywhere', () => {
    const wet = places.filter(([x, z]) => depthAt(x, z) > 0);
    const far = places.filter(
      ([x, z]) => !wet.some(([u, w]) => (x - u) ** 2 + (z - w) ** 2 <= 110 ** 2),
    );
    expect(far).toEqual([]);
  });

  // The steepest run of the stream falls just under half a metre in the 2 metres looked across.
  test('stays where it is put: nowhere is there water with a drop beside it', () => {
    for (const x of every(2))
      for (const z of every(2)) {
        const water = waterAt(x, z);
        if (!water) continue;
        for (const [u, w] of [
          [x - 2, z],
          [x + 2, z],
          [x, z - 2],
          [x, z + 2],
        ] as const)
          if (!waterAt(u, w) && Math.abs(u) <= half && Math.abs(w) <= half)
            expect(groundAt(u, w).height).toBeGreaterThan(water.level - 0.5);
      }
  });
});

describe('zones', () => {
  test.each([
    ['ridge', -230, 0],
    ['forest floor', -110, 100],
    ['forest floor', 180, -40],
    ['riverbank', 68, -120],
    ['deep water', 45, 150],
  ] as const)('%s at %d, %d', (zone, x, z) => {
    expect(zoneAt(x, z)).toBe(zone);
  });
});
