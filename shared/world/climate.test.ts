import { describe, expect, test } from 'vitest';
import { airTemperature } from './climate.ts';

const climate = { warmestDay: 30, coldestNight: 10, ridgeCooler: 8 };
const at = (phase: 'day' | 'night', progress: number, altitude = 0) =>
  airTemperature({ phase, progress }, altitude, climate);

describe('the temperature', () => {
  test('is lowest at sunrise and highest in the afternoon', () => {
    expect(at('day', 0)).toBeCloseTo(10, 5);
    expect(at('day', 2 / 3)).toBeCloseTo(30, 5);
  });

  test('rises all morning and falls all night', () => {
    expect(at('day', 0.4)).toBeGreaterThan(at('day', 0.2));
    expect(at('night', 0.8)).toBeLessThan(at('night', 0.2));
  });

  test('never jumps at sunset or sunrise', () => {
    expect(at('night', 0)).toBeCloseTo(at('day', 1), 5);
    expect(at('night', 1)).toBeCloseTo(at('day', 0), 5);
  });

  test('is lower the higher you climb', () => {
    expect(at('day', 0.5, 1)).toBeCloseTo(at('day', 0.5) - 8, 5);
    expect(at('day', 0.5, 0.5)).toBeCloseTo(at('day', 0.5) - 4, 5);
  });
});
