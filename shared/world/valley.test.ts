import { beforeEach, describe, expect, test } from 'vitest';
import { buildValley, type Ground, theValley, type Zone } from './valley.ts';

const half = 250;
/** A fresh one for each test, so that mutation testing sees which tests rely on the code that builds it. */
let valley: ReturnType<typeof buildValley>;
beforeEach(() => {
  valley = buildValley();
});
const groundAt = (x: number, z: number) => valley.groundAt(x, z);
const waterAt = (x: number, z: number) => valley.waterAt(x, z);
const zoneAt = (x: number, z: number) => valley.zoneAt(x, z);
const depthAt = (x: number, z: number) => waterAt(x, z)?.depth ?? 0;
const every = (step: number) =>
  Array.from({ length: Math.floor((half * 2) / step) + 1 }, (_, i) => -half + i * step);
const places = every(5).flatMap((x) => every(5).map((z) => [x, z] as const));
const mean = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0) / numbers.length;
/** The average height along a line from north to south. */
const across = (x: number) => mean(every(5).map((z) => groundAt(x, z).height));

/** One place of each kind, and both sides of most edges: the height, the water's surface and the zone. */
describe('at chosen places', () => {
  test.each<[number, number, number, number | null, Zone]>([
    [-230, 0, 71.061, null, 'ridge'],
    [-231, 137, 70.669, null, 'ridge'],
    [-180, -90, 59.133, null, 'ridge'],
    [-148, -135, 44.954, 45.456, 'forest floor'],
    [-122, -92, 38.076, 38.596, 'forest floor'],
    [-110, 100, 29.2, null, 'forest floor'],
    [-101, -60, 27.389, 27.649, 'forest floor'],
    [-97, -58, 26.056, 26.542, 'forest floor'],
    [-60, -44, 15.964, null, 'forest floor'],
    [-45, 2, 12.897, 13.469, 'forest floor'],
    [-12, 14, 3.332, 3.852, 'forest floor'],
    [10, 12, 0.68, 1.198, 'riverbank'],
    [28, 10, -0.729, 0, 'riverbank'],
    [20, -200, -0.572, 0, 'riverbank'],
    [45, 150, -5.678, 0, 'deep water'],
    [47, 160, -4.611, 0, 'deep water'],
    [68, -120, 1.342, null, 'riverbank'],
    [90, 0, 2, null, 'forest floor'],
    [180, -40, 8.637, null, 'forest floor'],
    [240, 200, 15.756, null, 'forest floor'],
    [-205, 205, 68.604, null, 'ridge'],
    [130, -170, 7.184, null, 'forest floor'],
    [-228, 200, 66.94, 67.96, 'ridge'],
    [-215, 125, 68.817, 69.806, 'ridge'],
    [-48, 35, 16.158, null, 'forest floor'],
    [-260, 260, 69.182, null, 'ridge'],
  ])('%d, %d', (x, z, height, level, zone) => {
    expect(groundAt(x, z).height).toBeCloseTo(height, 2);
    const water = waterAt(x, z);
    if (level === null) expect(water).toBeUndefined();
    else expect(water?.level).toBeCloseTo(level, 2);
    expect(zoneAt(x, z)).toBe(zone);
  });

  test('the stream falls from its spring like this, every fourth of its short pieces', () => {
    const levels = valley.stream.points.filter((_, i) => i % 4 === 0);
    expect(levels.map((point) => Number(point.level.toFixed(3)))).toEqual([
      45.456, 43.278, 38.596, 32.742, 26.542, 20.959, 16.958, 15.476, 13.469, 8.513, 3.852, 1.537,
      0,
    ]);
  });
});

test('the server and each device build the shared one only once', () => {
  expect(theValley()).toBe(theValley());
  expect(theValley().half).toBe(valley.half);
});

describe('the shape of the valley', () => {
  test('is 500 metres across', () => {
    expect(valley.half).toBe(250);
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

/**
 * The server and every device build the ground from the same file. This and the sweeps of the whole map come after the
 * checks at single places, because mutation testing stops at the first failure.
 */
test('changing the shape, water or zones of the valley needs a new map version', () => {
  let sum = 0;
  const count = (value: number) => {
    sum = (Math.imul(sum, 31) + value) | 0;
  };
  const zones: Zone[] = ['deep water', 'riverbank', 'forest floor', 'ridge'];
  const { half, spacing, heights, waterAt, zoneAt } = valley;
  for (const height of heights()) count(Math.round(height * 100));
  for (let z = -half; z <= half; z += spacing)
    for (let x = -half; x <= half; x += spacing) {
      count(Math.round((waterAt(x, z)?.level ?? -1) * 100));
      count(zones.indexOf(zoneAt(x, z)));
    }
  expect([valley.version, sum]).toEqual([1, -913239579]);
});

describe('the surface goes on until the ground rises out of it, so nobody drops off the edge of the water', () => {
  /** How deep the water still is where it ends, going this way from its middle. */
  const deepWhereItEnds = (x: number, z: number, east: number, south: number) => {
    let deep = Number.NaN;
    for (let far = 0; far < 30; far += 0.05) {
      const at = [x + east * far, z + south * far] as const;
      const level = valley.surfaceAt(...at);
      if (level === undefined) return deep;
      deep = level - groundAt(...at).height;
    }
    return Number.NaN;
  };

  test('on both sides of the river', () => {
    // Its middle here, where it is straight from north to south.
    const ends = Array.from({ length: 60 }, (_, i) => -240 + i * 2).flatMap((z) => {
      const middle = 40 - ((z + 250) / 150) * 8;
      return [1, -1].map((east) => deepWhereItEnds(middle, z, east, 0));
    });
    expect(Math.max(...ends)).toBeLessThan(0.01);
  });

  test('all round every pond', () => {
    const ends = valley.ponds.flatMap(({ x, z }) =>
      Array.from({ length: 24 }, (_, i) => (i * Math.PI) / 12).map((way) =>
        deepWhereItEnds(x, z, Math.sin(way), Math.cos(way)),
      ),
    );
    expect(Math.max(...ends)).toBeLessThan(0.01);
  });
});
