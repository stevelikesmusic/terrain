import { describe, expect, test } from 'vitest';
import { grassAt, grassCount, grassSquare, wornBy } from './grass-squares.ts';
import { pathsOf } from './paths.ts';
import { plantsOf } from './plants.ts';
import { theValley } from './valley.ts';

const valley = theValley();
const { half, waterAt } = valley;

describe('grass', () => {
  test('grows in squares of a metre, each with its own number', () => {
    expect(grassAt(grassSquare(6.2, 5.9))).toEqual({ x: 6.5, z: 5.5 });
    expect(grassSquare(7.2, 5.9)).toBe(grassSquare(6.2, 5.9) + 1);
    expect(grassSquare(6.2, 6.9)).toBe(grassSquare(6.2, 5.9) + half * 2);
    expect(grassSquare(-half + 0.5, -half + 0.5)).toBe(0);
    expect(grassCount()).toBe((half * 2) ** 2);
  });

  test('has no square beyond the valley or between two numbers', () => {
    for (const at of [-1, 0.5, grassCount()]) expect(grassAt(at)).toBeUndefined();
    expect(grassAt(0)).toBeDefined();
    expect(grassAt(grassCount() - 1)).toBeDefined();
  });

  test('does not grow in water', () => {
    let x = -half + 0.5;
    while (!waterAt(x, 0.5)) x++;
    expect(grassAt(grassSquare(x, 0.5))).toBeUndefined();
  });

  test('is worn away where the middle of a square is close to a step of a path', () => {
    expect(wornBy([{ x: 10.5, z: 20.5 }])).toEqual(new Set(['10,20']));
    // Near a corner, all four squares that meet there.
    expect(wornBy([{ x: 11, z: 21 }])).toEqual(new Set(['10,20', '11,20', '10,21', '11,21']));
    expect(wornBy([{ x: -3.1, z: 7.5 }])).toEqual(new Set(['-4,7', '-3,7']));
    expect(wornBy([{ x: 2.5, z: -7.9 }])).toEqual(new Set(['2,-9', '2,-8']));
  });

  test('does not grow on the paths of the valley', () => {
    const steps = pathsOf(valley, plantsOf(valley, 'tree')).flat();
    const worn = [...wornBy(steps)].map((key) => key.split(',').map(Number) as [number, number]);
    expect(worn.length).toBeGreaterThan(500);
    const grown = worn.filter(([x, z]) => grassAt(grassSquare(x + 0.5, z + 0.5)));
    expect(grown).toEqual([]);
  });
});
