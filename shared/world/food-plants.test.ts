import { describe, expect, test } from 'vitest';
import { FOOD_KINDS, foodPlantsOf } from './food-plants.ts';
import { plantsOf } from './plants.ts';
import { saplingsOf } from './saplings.ts';
import map from './valley.json' with { type: 'json' };
import { theValley } from './valley.ts';

const valley = theValley();
const plants = foodPlantsOf(valley);
const of = (kind: string) => plants.filter((plant) => plant.kind === kind);
const WATER_WITHIN = 3;

/** Whether water comes within this many metres, looked for round about. */
const isByWater = (x: number, z: number, metres: number) =>
  Array.from({ length: 24 }, (_, i) => (i / 24) * 2 * Math.PI).some((way) =>
    [0.5, 1].some((share) =>
      valley.waterAt(x + Math.sin(way) * metres * share, z + Math.cos(way) * metres * share),
    ),
  );

describe('the plants to eat', () => {
  test('are three kinds, and there is plenty of each', () => {
    expect(FOOD_KINDS).toEqual(['lanternpod', 'rubyberry', 'skyplum']);
    for (const kind of FOOD_KINDS) expect(of(kind).length).toBeGreaterThan(15);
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
    for (const { x, z } of plants) {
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
        const nearest = Math.min(...plants.map((one) => Math.hypot(one.x - x, one.z - z)));
        farthest = Math.max(farthest, nearest);
      }
    expect(farthest).toBeLessThan(60);
  });
});
