import { describe, expect, test } from 'vitest';
import { patternPicture } from './pattern-picture.ts';

const SIZE = 64;
const picture = patternPicture(SIZE);
const at = (x: number, y: number, channel: number) =>
  picture[(((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)) * 4 + channel] as number;
const all = Array.from({ length: SIZE }, (_, i) => i);

describe.each([
  ['spots', 0],
  ['stripes', 1],
  ['bands', 2],
  ['shades', 3],
])('the picture of %s', (_, channel) => {
  test('can be laid side by side without an edge', () => {
    const steps = (from: number, to: number) =>
      all.flatMap((i) => [
        Math.abs(at(from, i, channel) - at(to, i, channel)),
        Math.abs(at(i, from, channel) - at(i, to, channel)),
      ]);
    const inside = Math.max(...all.slice(1).flatMap((x) => steps(x - 1, x)));
    expect(Math.max(...steps(SIZE - 1, SIZE))).toBeLessThanOrEqual(inside);
  });

  test('has both skin and pattern in it', () => {
    const values = all.flatMap((x) => all.map((y) => at(x, y, channel)));
    expect(Math.max(...values)).toBeGreaterThan(190);
    expect(Math.min(...values)).toBeLessThan(70);
  });
});
