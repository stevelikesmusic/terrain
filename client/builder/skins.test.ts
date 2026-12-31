import { loadDesign, saveDesign } from '@terrain/shared/design/save.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { ribbon, strider } from '@terrain/shared/testing/examples.ts';
import { describe, expect, test } from 'vitest';
import { paint } from './shaping.ts';
import { SKINS, wear, withoutPattern } from './skins.ts';

describe('a ready-made skin', () => {
  test.each(Object.entries(SKINS))('%s can be worn, saved and opened again', (_, skin) => {
    for (const design of [starter, ribbon, strider]) {
      const worn = wear(design, skin);
      expect(loadDesign(saveDesign(worn))).toEqual({ ok: true, design: worn });
      // Scales are heavier than skin, so a new look must not bring them along.
      expect({ ...worn, color: design.color }).toEqual(design);
    }
  });

  test('is what the first creature wears', () => {
    expect(Object.values(SKINS)).toContainEqual(starter.color);
  });
});

describe('after a new color', () => {
  test.each(Object.entries(SKINS))('the pattern of %s can still be seen', (_, skin) => {
    for (const base of [skin.accent, '#3f7fd6', '#f7cf46', '#8b929c']) {
      const { color } = paint(wear(starter, skin), base);
      expect(color.base).toBe(base);
      expect(color.pattern).toBe(skin.pattern);
      expect(farApart(color.accent, base)).toBeGreaterThan(60);
    }
  });

  test('a creature without a pattern still has none', () => {
    expect(paint(withoutPattern(starter), '#3f7fd6').color.pattern).toBe('plain');
  });
});

test('a pattern can be taken off, and the colors stay', () => {
  const { color } = withoutPattern(wear(starter, SKINS.Berry));
  expect(color).toMatchObject({ pattern: 'plain', base: SKINS.Berry.base });
});

const farApart = (a: string, b: string) =>
  Math.hypot(
    ...[1, 3, 5].map(
      (at) => Number.parseInt(a.slice(at, at + 2), 16) - Number.parseInt(b.slice(at, at + 2), 16),
    ),
  );
