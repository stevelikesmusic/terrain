import { describe, expect, test } from 'vitest';
import { starter } from '../design/starter.ts';
import { change } from '../testing/bodies.ts';
import { ribbon, strider, trundler } from '../testing/examples.ts';
import { mouthTop } from './mouth-top.ts';

const legs = (design: typeof strider, millimetres: number) =>
  change(design, ({ parts }) => {
    for (const part of parts) if (part.type === 'leg') part.length = millimetres;
  });

describe('how high a mouth gets', () => {
  // Close to where the drawn creature has its nose with its head right up.
  test.each([
    ['the first creature', starter, 0.928],
    ['one on two legs', strider, 1.518],
    ['one on six short legs', trundler, 0.62],
    ['one without legs', ribbon, 0.138],
    ['one on long legs', legs(strider, 1500), 2.205],
  ])('%s', (_, design, metres) => {
    expect(mouthTop(design)).toBeCloseTo(metres, 3);
  });

  test('without legs, is no higher for a back that is only flatter', () => {
    const flat = change(ribbon, ({ spine }) => {
      for (const segment of spine) segment.depth = 60;
    });
    expect(mouthTop(flat)).toBeCloseTo(0.113, 3);
    expect(mouthTop(flat)).toBeLessThan(mouthTop(ribbon));
  });

  test('is not changed by arms that hang ahead of the legs it stands on', () => {
    const withArms = change(strider, ({ parts }) => {
      const leg = parts.find((part) => part.type === 'leg');
      if (leg?.type === 'leg') parts.push({ ...leg, id: 30, along: 75, length: 120, width: 40 });
    });
    expect(mouthTop(withArms)).toBeCloseTo(mouthTop(strider), 3);
  });

  test('is higher on longer legs', () => {
    expect(mouthTop(legs(strider, 1500))).toBeGreaterThan(mouthTop(strider) + 0.5);
  });
});
