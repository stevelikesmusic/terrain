import tuning from '@terrain/shared/tuning/tuning.json' with { type: 'json' };
import { describe, expect, it } from 'vitest';
import { lightAt, type Triple } from './sky-light.ts';
import { vividly } from './vivid-light.ts';

const lengths = {
  dayLightSeconds: tuning.sky.dayLightSeconds.value,
  nightSeconds: tuning.sky.nightSeconds.value,
};
const day = lengths.dayLightSeconds;
const warmth = ([red, , blue]: Triple) => red / blue;

describe('High’s light', () => {
  it.each([
    ['morning', day * 0.15],
    ['noon', day * 0.5],
    ['sunset', day * 0.92],
  ])('has warm sun against cool shade in the %s', (_, at) => {
    const plain = lightAt(at, lengths);
    const vivid = vividly(plain);
    expect(warmth(vivid.lampColor)).toBeGreaterThan(warmth(vivid.fillColor) * 1.3);
    // More of the light comes from the sun, so that what it reaches stands out from what it does not.
    expect(vivid.lampStrength / vivid.fillStrength).toBeGreaterThan(
      (1.3 * plain.lampStrength) / plain.fillStrength,
    );
  });

  it('leaves the sky, the sun’s place and the stars as they were', () => {
    const plain = lightAt(day * 0.92, lengths);
    const { lampColor, lampStrength, fillColor, fillStrength, ...rest } = vividly(plain);
    expect(plain).toMatchObject(rest);
  });

  it('is no brighter at night than the plain light', () => {
    const plain = lightAt(day + lengths.nightSeconds / 2, lengths);
    expect(vividly(plain).lampStrength).toBeCloseTo(plain.lampStrength);
  });
});
