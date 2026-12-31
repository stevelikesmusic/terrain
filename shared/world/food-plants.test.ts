import { describe, expect, test } from 'vitest';
import { FOOD_KINDS, foodPlantsOf } from './food-plants.ts';
import { plantsOf } from './plants.ts';
import { saplingsOf } from './saplings.ts';
import map from './valley.json' with { type: 'json' };
import { theValley } from './valley.ts';

const valley = theValley();
// Asked for inside the tests only: what is worked out while the file loads belongs to no test.
const plants = () => foodPlantsOf(valley);
const of = (kind: string) => plants().filter((plant) => plant.kind === kind);
const WATER_WITHIN = 3;

/** Whether water comes within this many metres, looked for round about. */
const isByWater = (x: number, z: number, metres: number) =>
  Array.from({ length: 24 }, (_, i) => (i / 24) * 2 * Math.PI).some((way) =>
    [0.5, 1].some((share) =>
      valley.waterAt(x + Math.sin(way) * metres * share, z + Math.cos(way) * metres * share),
    ),
  );

describe('the plants to eat', () => {
  // Devices and the server know a plant by its number, so the same plant must have it on every one of them.
  test.each([
    [
      'lanternpod',
      49,
      [
        [0, 18.264, -231.131, 0.957, 0.925],
        [1, 57.475, -188.983, 1.001, 0.642],
        [24, -206.3, 125, 1.067, 0.903],
        [48, 200.15, 131.6, 0.929, 0.285],
      ],
      [-356.274, 242.132],
    ],
    [
      'rubyberry',
      88,
      [
        [49, -138.498, -229.485, 1.055, 0.453],
        [50, -85.617, -236.745, 0.859, 0.118],
        [93, 88.928, -8.625, 1.094, 0.412],
        [136, 232.045, 221.799, 0.971, 0.015],
      ],
      [3868.934, -376.679],
    ],
    [
      'skyplum',
      66,
      [
        [137, -238.246, -217.248, 0.957, 0.558],
        [138, -169.148, -216.593, 0.92, 0.467],
        [170, 17.794, 2.729, 1.083, 0.18],
        [202, 74.906, 228.511, 1.139, 0.352],
      ],
      [-4636.87, -167.283],
    ],
  ])('the %s has its %i plants where everyone has them', (kind, count, some, [east, south]) => {
    const mine = of(kind);
    expect(mine).toHaveLength(count);
    for (const [number = 0, x, z, size, turn] of some) {
      const plant = plants()[number];
      expect(plant).toMatchObject({ kind });
      expect([plant?.x, plant?.z, plant?.size, plant?.turn].map((n) => n?.toFixed(3))).toEqual(
        [x, z, size, turn].map((n) => n?.toFixed(3)),
      );
    }
    // Every one of them counts in these, so that none of the others has moved either.
    expect(mine.reduce((sum, plant) => sum + plant.x, 0)).toBeCloseTo(east ?? 0, 2);
    expect(mine.reduce((sum, plant) => sum + plant.z, 0)).toBeCloseTo(south ?? 0, 2);
  });

  test('are three kinds, and there is plenty of each', () => {
    expect(FOOD_KINDS).toEqual(['lanternpod', 'rubyberry', 'skyplum']);
    for (const kind of FOOD_KINDS) expect(of(kind).length).toBeGreaterThan(15);
  });

  test('are worked out once, since each step of the rules asks for them', () => {
    const first = plants();
    expect(foodPlantsOf(valley)).toBe(first);
  });

  test('stand where they are at home: by the water, in the forest, or on the meadow and ridge', () => {
    for (const { x, z } of of('lanternpod')) expect(isByWater(x, z, WATER_WITHIN)).toBe(true);
    for (const { x, z } of of('rubyberry')) expect(valley.zoneAt(x, z)).toBe('forest floor');
    for (const { x, z } of of('skyplum'))
      expect(['riverbank', 'ridge']).toContain(valley.zoneAt(x, z));
  });

  test('stand on dry ground, clear of trunks and stems, and not where players start', () => {
    const wood = [
      ...plantsOf(valley, 'tree').map(({ x, z, radius }) => ({ x, z, radius })),
      ...saplingsOf(valley),
    ];
    for (const { x, z } of plants()) {
      expect(valley.waterAt(x, z)).toBeUndefined();
      expect(Math.hypot(x, z)).toBeGreaterThanOrEqual(map.plants.clearing);
      expect(wood.every((one) => Math.hypot(one.x - x, one.z - z) > one.radius + 1)).toBe(true);
    }
  });

  test('are within twenty seconds of walking from anywhere a creature can stand', () => {
    let farthest = 0;
    for (let x = -240; x <= 240; x += 10)
      for (let z = -240; z <= 240; z += 10) {
        if (valley.zoneAt(x, z) === 'deep water') continue;
        const nearest = Math.min(...plants().map((one) => Math.hypot(one.x - x, one.z - z)));
        farthest = Math.max(farthest, nearest);
      }
    expect(farthest).toBeLessThan(60);
  });
});
