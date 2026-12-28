import { describe, expect, test } from 'vitest';
import { skyAt } from './sky.ts';

const lengths = { dayLightSeconds: 100, nightSeconds: 50 };

describe('the sky over a terrain', () => {
  test('a new terrain begins at sunrise', () => {
    expect(skyAt(0, lengths)).toEqual({ phase: 'day', progress: 0 });
  });

  test('daylight is half over when half its length has passed', () => {
    expect(skyAt(50, lengths)).toEqual({ phase: 'day', progress: 0.5 });
  });

  test('night starts the moment daylight ends', () => {
    expect(skyAt(99, lengths).phase).toBe('day');
    expect(skyAt(100, lengths)).toEqual({ phase: 'night', progress: 0 });
  });

  test('night runs for its own length, not the length of daylight', () => {
    expect(skyAt(125, lengths)).toEqual({ phase: 'night', progress: 0.5 });
  });

  test('the sun rises again after night, on every later day', () => {
    expect(skyAt(150, lengths)).toEqual({ phase: 'day', progress: 0 });
    expect(skyAt(150 * 7 + 125, lengths)).toEqual({ phase: 'night', progress: 0.5 });
  });
});
