import { describe, expect, test } from 'vitest';
import type { FoodKind } from './food-plants.ts';
import { FRUIT_PLACES, fruitAt } from './fruit-places.ts';

const plant = (kind: FoodKind, more: object = {}) => ({
  kind,
  x: 10,
  z: -20,
  size: 1,
  turn: 0,
  ...more,
});

describe('where fruit grows', () => {
  // The models are built round these places, and the server picks by them, so a move would show on both.
  test.each<[FoodKind, [x: number, up: number, z: number][]]>([
    [
      'lanternpod',
      [
        [10.42, 1.0, -19.92],
        [9.64, 1.12, -19.78],
        [9.92, 0.92, -20.4],
      ],
    ],
    [
      'rubyberry',
      [
        [10.48, 0.86, -19.88],
        [9.64, 0.98, -19.7],
        [9.9, 0.78, -20.48],
      ],
    ],
    [
      'skyplum',
      [
        [10.27, 0.86, -19.95],
        [9.82, 1.05, -19.82],
        [9.92, 0.76, -20.27],
      ],
    ],
  ])('on a %s', (kind, places) => {
    expect(FRUIT_PLACES[kind]).toHaveLength(places.length);
    for (const [fruit, [x, up, z]] of places.entries()) {
      const at = fruitAt(plant(kind), fruit);
      expect(at.x).toBeCloseTo(x);
      expect(at.up).toBeCloseTo(up);
      expect(at.z).toBeCloseTo(z);
    }
  });

  test('turns with its plant, a quarter turn at a time, and grows with it', () => {
    // At rest it is 0.42 to the east and 0.08 to the south.
    const at = (turn: number) => fruitAt(plant('lanternpod', { turn, size: 2 }), 0);
    expect(at(0.25).x).toBeCloseTo(10.16);
    expect(at(0.25).z).toBeCloseTo(-20.84);
    expect(at(0.5).x).toBeCloseTo(9.16);
    expect(at(0.5).z).toBeCloseTo(-20.16);
    expect(at(0.25).up).toBeCloseTo(2);
  });
});
