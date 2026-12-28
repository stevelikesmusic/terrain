import { describe, expect, test } from 'vitest';
import { type Ground, valley } from './valley.ts';

const { half, groundAt, waterAt, zoneAt } = valley;
const depthAt = (x: number, z: number) => waterAt(x, z)?.depth ?? 0;
const every = (step: number) =>
  Array.from({ length: Math.floor((half * 2) / step) + 1 }, (_, i) => -half + i * step);
const places = every(5).flatMap((x) => every(5).map((z) => [x, z] as const));
const mean = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0) / numbers.length;
/** The average height along a line from north to south. */
const across = (x: number) => mean(every(5).map((z) => groundAt(x, z).height));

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
    // Both triangles of every square of the map.
    for (const x of every(1))
      for (const z of every(1))
        for (const inside of [0.25, 0.75]) {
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
  /** Across a metre square, the ground is two flat triangles, which is how it is drawn too. */
  test('is flat triangles that meet at the corners', () => {
    const at = (x: number, z: number) => groundAt(x, z).height;
    for (const [x, z] of [
      [-101, 33],
      [12, -7],
      [200, 118],
    ] as const) {
      expect(at(x + 0.5, z + 0.5)).toBeCloseTo((at(x + 1, z) + at(x, z + 1)) / 2, 5);
      expect(at(x + 0.25, z + 0.25)).toBeCloseTo(
        (2 * at(x, z) + at(x + 1, z) + at(x, z + 1)) / 4,
        5,
      );
      expect(at(x + 0.75, z + 0.75)).toBeCloseTo(
        (2 * at(x + 1, z + 1) + at(x + 1, z) + at(x, z + 1)) / 4,
        5,
      );
      expect(at(x + 0.75, z + 0.5)).toBeCloseTo(
        (at(x + 1, z + 1) + 2 * at(x + 1, z) + at(x, z + 1)) / 4,
        5,
      );
    }
  });

  test('gives the line between two triangles to the north-western one', () => {
    expect(groundAt(-101.5, 33.5).slope).toEqual(groundAt(-101.75, 33.25).slope);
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

  test('there is water within 110 metres of everywhere', () => {
    const wet = places.filter(([x, z]) => depthAt(x, z) > 0);
    const far = places.filter(
      ([x, z]) => !wet.some(([u, w]) => (x - u) ** 2 + (z - w) ** 2 <= 110 ** 2),
    );
    expect(far).toEqual([]);
  });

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
            expect(groundAt(u, w).height).toBeGreaterThan(water.level - 0.6);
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

/** The server and every device build the ground from the same file. */
test('changing the shape of the valley needs a new map version', () => {
  let sum = 0;
  for (const height of valley.heights) sum = (Math.imul(sum, 31) + Math.round(height * 100)) | 0;
  expect([valley.version, sum]).toEqual([1, -1784561739]);
});
