import { describe, expect, test } from 'vitest';
import { lightAt, starAt, type Triple } from './sky-light.ts';

const LENGTHS = { dayLightSeconds: 480, nightSeconds: 240 };
const at = (seconds: number) => lightAt(seconds, LENGTHS);
const [sunrise, noon, sunset, midnight] = [at(0), at(240), at(480), at(600)];
const brightness = ([r, g, b]: Triple) => r + g + b;
const length = ([x, y, z]: Triple) => Math.hypot(x, y, z);

describe('the sun and moon', () => {
  test('the sun rises in the east, is high in the south at noon and sets in the west', () => {
    expect(sunrise.sun[0]).toBeGreaterThan(0.8);
    expect(sunrise.sun[1]).toBeCloseTo(0, 5);
    expect(noon.sun[1]).toBeGreaterThan(0.8);
    expect(noon.sun[2]).toBeGreaterThan(0);
    expect(sunset.sun[0]).toBeLessThan(-0.8);
  });

  test('the sun is under the ground at night, and the moon is up', () => {
    expect(midnight.sun[1]).toBeLessThan(-0.5);
    expect(midnight.moon[1]).toBeGreaterThan(0.5);
    expect(noon.moon[1]).toBeLessThan(-0.5);
  });

  test('every direction has length 1', () => {
    for (let t = 0; t < 720; t += 30) {
      for (const direction of [at(t).sun, at(t).moon, at(t).lamp])
        expect(length(direction)).toBeCloseTo(1, 5);
    }
  });

  test('the light comes from the sun by day and the moon by night, from above', () => {
    expect(noon.lamp).toEqual(noon.sun);
    expect(midnight.lamp).toEqual(midnight.moon);
  });
});

describe('the light', () => {
  test('is brightest at noon and dim at night, but never too dim to see by', () => {
    expect(noon.lampStrength).toBeGreaterThan(2);
    expect(midnight.lampStrength).toBeGreaterThan(0.2);
    expect(midnight.lampStrength).toBeLessThan(noon.lampStrength / 3);
    expect(midnight.fillStrength).toBeGreaterThan(0.4);
    expect(midnight.fillStrength).toBeLessThan(noon.fillStrength);
    // It is light enough at the first sunrise to find one's way.
    expect(sunrise.fillStrength).toBeGreaterThan(0.6);
  });

  test('has a blue sky at noon, a warm one at sunrise and sunset, and a dark one at night', () => {
    expect(noon.sky[2]).toBeGreaterThan(noon.sky[0] + 0.2);
    expect(sunrise.sky[0]).toBeGreaterThan(sunrise.sky[2]);
    expect(sunset.sky[0]).toBeGreaterThan(sunset.sky[2]);
    expect(brightness(midnight.sky)).toBeLessThan(brightness(noon.sky) / 3);
  });

  test('shows the stars at night only', () => {
    expect([sunrise.stars, noon.stars, sunset.stars]).toEqual([0, 0, 0]);
    expect(midnight.stars).toBe(1);
  });

  test('never jumps, at any time of the day or night, nor from one day to the next', () => {
    let biggest = 0;
    // The lamp's direction changes over from sun to moon while it gives no light.
    for (let t = 0; t < 1500; t += 0.25) {
      const [now, next] = [at(t), at(t + 0.25)];
      const moved = Math.max(...now.lamp.map((v, i) => Math.abs(v - (next.lamp[i] as number))));
      if (moved > 0.02) expect(Math.max(now.lampStrength, next.lampStrength)).toBeLessThan(0.05);
      const { lamp: _a, ...before } = now;
      const { lamp: _b, ...after } = next;
      const flat = (o: object) => Object.values(o).flat() as number[];
      flat(before).forEach((v, i) => {
        biggest = Math.max(biggest, Math.abs(v - (flat(after)[i] as number)));
      });
    }
    expect(biggest).toBeLessThan(0.02);
  });
});

describe('the stars', () => {
  const places = Array.from({ length: 400 }, (_, i) => starAt(i));

  test('are all over the sky, above the ground, and each in its own place', () => {
    for (const { direction } of places) {
      expect(length(direction)).toBeCloseTo(1, 5);
      expect(direction[1]).toBeGreaterThan(0);
    }
    // Every part of every quarter of the sky, low and high, has some.
    for (const east of [-1, 1])
      for (const south of [-1, 1])
        for (const [low, high] of [
          [0, 0.33],
          [0.33, 0.66],
          [0.66, 1],
        ] as const) {
          const there = places.filter(
            ({ direction: [x, y, z] }) => x * east > 0 && z * south > 0 && y > low && y <= high,
          );
          expect(there.length).toBeGreaterThan(15);
        }
  });

  test('are mostly small, with a few bright ones', () => {
    const small = places.filter(({ size }) => size < 2.4);
    expect(small.length).toBeGreaterThan(200);
    expect(places.some(({ size }) => size > 3.4)).toBe(true);
  });
});

describe('the colors of the sky from the horizon up', () => {
  test('grow deeper blue towards the top at noon', () => {
    expect(brightness(noon.zenith)).toBeLessThan(brightness(noon.sky) - 0.2);
    expect(noon.zenith[2]).toBeGreaterThan(noon.zenith[0] + 0.35);
  });

  test('are warm low down and still blue overhead at sunrise and sunset', () => {
    for (const low of [sunrise, sunset]) {
      expect(low.sky[0]).toBeGreaterThan(low.sky[2] + 0.2);
      expect(low.zenith[2]).toBeGreaterThan(low.zenith[0]);
    }
  });

  test('glow around the sun most while it is low, and not at all at night', () => {
    expect(sunrise.glow).toBeGreaterThan(0.6);
    expect(sunset.glow).toBeGreaterThan(0.6);
    expect(noon.glow).toBeLessThan(0.3);
    expect(noon.glow).toBeGreaterThan(0);
    expect(midnight.glow).toBe(0);
  });
});
