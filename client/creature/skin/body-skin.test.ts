import { expect, test } from 'vitest';
import { COLORS } from '../../builder/colors.ts';
import { linear } from '../paint.ts';
import { toneAt, tonesOf } from './body-skin.ts';

test.each(Object.entries(COLORS))(
  'seen from behind and above, %s is still that color',
  (_, hex) => {
    const chosen = linear(hex);
    const tones = tonesOf(chosen, linear('#ffffff'));
    // Only the line along the back is darker, and it's a shade of the same color, not of another.
    const back = toneAt(tones, 0);
    const shade = back[0] / chosen[0];
    expect(shade).toBeGreaterThan(0.5);
    expect(shade).toBeLessThan(0.8);
    for (const [i, value] of back.entries())
      expect(value).toBeCloseTo((chosen[i] as number) * shade);
    for (const round of [0.25, 0.35, 0.5]) expect(toneAt(tones, round)).toEqual(chosen);
  },
);
