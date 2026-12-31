import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, test } from 'vitest';
import { lightAt, type Triple } from './sky-light.ts';
import { depthUnder, sunken } from './water-light.ts';

const valley = theValley();
/** The deepest water there is. */
const pool = { x: 45, z: 150 };
const level = valley.waterAt(pool.x, pool.z)?.level as number;
const day = { dayLightSeconds: 1000, nightSeconds: 1000 };
const noon = lightAt(500, day);
const midnight = lightAt(1500, day);
const bright = ([r, g, b]: Triple) => r + g + b;

describe('whether a place is under water', () => {
  test('is how far below the surface it is', () => {
    expect(depthUnder(valley, { ...pool, y: level - 1.25 })).toBeCloseTo(1.25);
  });

  test('is not so above the surface', () => {
    expect(depthUnder(valley, { ...pool, y: level + 0.01 })).toBeUndefined();
  });

  test('is not so on dry land, however low', () => {
    expect(valley.waterAt(0, 0)).toBeUndefined();
    expect(depthUnder(valley, { x: 0, y: -50, z: 0 })).toBeUndefined();
  });
});

describe('the light under water', () => {
  test('is the color of water: more blue and green than red', () => {
    const [red, green, blue] = sunken(noon, 1).water;
    expect(green).toBeGreaterThan(red * 1.5);
    expect(blue).toBeGreaterThan(red * 1.5);
  });

  test('gets darker the deeper you are', () => {
    const [shallow, deep] = [sunken(noon, 0.3), sunken(noon, 3)];
    expect(bright(deep.water)).toBeLessThan(bright(shallow.water) * 0.75);
    expect(deep.light.lampStrength).toBeLessThan(shallow.light.lampStrength);
    expect(deep.light.fillStrength).toBeLessThan(shallow.light.fillStrength);
    expect(shallow.light.lampStrength).toBeLessThan(noon.lampStrength);
  });

  test('follows the time of day, and is never wholly black', () => {
    const [byDay, byNight] = [sunken(noon, 1), sunken(midnight, 1)];
    expect(bright(byNight.water)).toBeLessThan(bright(byDay.water) * 0.5);
    expect(bright(byNight.water)).toBeGreaterThan(0.02);
  });

  test('is what fills the sky, with no stars in it', () => {
    const under = sunken(midnight, 1);
    expect(under.light.sky).toEqual(under.water);
    expect(under.light.stars).toBe(0);
  });
});
