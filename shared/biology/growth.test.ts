import { describe, expect, test } from 'vitest';
import type { Design } from '../design/format.ts';
import { change, partsOf, tuning, withoutParts } from '../testing/bodies.ts';
import { ribbon, strider, trundler } from '../testing/examples.ts';
import { bodyTraits } from './body.ts';
import { type GrowthTuning, growthOf } from './growth.ts';
import { legCount } from './legs.ts';

const simple: GrowthTuning = {
  growth: { budget: 100, perKilo: 0.5, perLeg: 6, perLegMetre: 0, perSense: 10, perOrgan: 20 },
};
const bare = change(withoutParts(strider, 'ear'), (d) => {
  Object.assign(d.organs, { heart: 50, lungs: 30, gills: 20, brain: 50, stomach: 50 });
  for (const eye of partsOf(d, 'eye')) eye.length = 75;
});
const growth = (design: Design, dryWeightKg = 10) => growthOf(design, { dryWeightKg }, simple);

describe('the growth budget', () => {
  test('counts size, every leg, every eye and ear, and the organs', () => {
    // 5 for 10 kg, 12 for two legs, 10 for two half-sized eyes, 40 for two whole organs' worth.
    expect(growth(bare)).toBeCloseTo(67, 5);
    expect(growth(bare, 30)).toBeCloseTo(77, 5);
  });

  test('longer legs take more of it', () => {
    const legged = (length: number) => {
      const design = change(bare, (d) => {
        for (const leg of partsOf(d, 'leg')) leg.length = length;
      });
      const rated = { growth: { ...simple.growth, perLegMetre: 10 } };
      return growthOf(design, { dryWeightKg: 10 }, rated);
    };
    // Two legs: 10 more for each half metre longer that both become.
    expect(legged(1000) - legged(500)).toBeCloseTo(10, 5);
  });

  test('a longer tail takes none of the points for leg length', () => {
    const rated = { growth: { ...simple.growth, perLegMetre: 10 } };
    const tailed = (length: number) => {
      const design = change(bare, (d) => {
        for (const tail of partsOf(d, 'tail')) tail.length = length;
      });
      expect(partsOf(design, 'tail')).not.toEqual([]);
      return growthOf(design, { dryWeightKg: 10 }, rated);
    };
    expect(tailed(1000)).toBe(tailed(200));
  });

  test('ears count like eyes', () => {
    const eared = change(bare, (d) => {
      // biome-ignore format: one part per line reads as a table
      d.parts.push({ id: 90, type: 'ear', style: 'round', on: 1, along: 30, around: 45, mirrored: true, length: 250, width: 60, hardness: 0 });
    });
    expect(growth(eared) - growth(bare)).toBeCloseTo(10, 5);
  });

  test('a mirrored leg is two', () => {
    expect(legCount(strider)).toBe(2);
    expect(legCount(trundler)).toBe(6);
    expect(legCount(ribbon)).toBe(0);
  });

  const taken = (design: Design) => {
    const body = bodyTraits(design, { altitude: 0, wetness: 0, roughness: 0 }, tuning);
    return growthOf(design, body, tuning);
  };

  test.each([
    ['strider', strider],
    ['trundler', trundler],
    ['ribbon', ribbon],
  ])('the %s fits in the budget', (_, design) => {
    expect(taken(design)).toBeLessThanOrEqual(tuning.growth.budget);
  });

  test('eight legs and every organ at its biggest do not', () => {
    const greedy = change(trundler, (d) => {
      const [leg] = partsOf(trundler, 'leg');
      if (leg) d.parts.push({ ...leg, id: 301, along: 90 });
      Object.assign(d.organs, { heart: 100, lungs: 100, gills: 100, brain: 100, stomach: 100 });
    });
    expect(taken(greedy)).toBeGreaterThan(tuning.growth.budget);
  });
});
