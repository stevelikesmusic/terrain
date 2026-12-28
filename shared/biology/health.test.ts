import { describe, expect, test } from 'vitest';
import type { Design } from '../design/format.ts';
import { change, tuning } from '../testing/bodies.ts';
import { strider } from '../testing/examples.ts';
import {
  type HealthTuning,
  healingOf,
  injure,
  paceOfWound,
  passHealing,
  toughnessOf,
  unhurt,
} from './health.ts';

const covered = (type: 'skin' | 'fur' | 'scales', thickness: number) =>
  change(strider, (d) => {
    d.covering = { type, thickness };
  });
const tough = (design: Design) => toughnessOf(design, tuning);

describe('toughness', () => {
  test('a harder body is hurt less', () => {
    const hard = change(strider, (d) => {
      for (const s of d.spine) s.hardness = 100;
    });
    expect(tough(hard)).toBeGreaterThan(tough(strider));
  });

  test.each(['skin', 'scales'] as const)('thicker %s is tougher', (type) => {
    expect(tough(covered(type, 100))).toBeGreaterThan(tough(covered(type, 10)));
  });

  test('scales are tougher than skin, and nothing is beyond harm', () => {
    expect(tough(covered('scales', 100))).toBeGreaterThan(tough(covered('skin', 100)));
    const armoured = change(covered('scales', 100), (d) => {
      for (const s of d.spine) s.hardness = 100;
    });
    expect(tough(armoured)).toBeLessThan(1);
  });
});

describe('healing', () => {
  const rate = (design: Design, stage: 'baby' | 'young' | 'adult' | 'elder') =>
    healingOf(design, stage, tuning);

  test('the young heal fastest and elders slowest', () => {
    expect(rate(strider, 'young')).toBeGreaterThan(rate(strider, 'adult'));
    expect(rate(strider, 'adult')).toBeGreaterThan(rate(strider, 'elder'));
  });

  test('babies heal as fast as the young', () => {
    expect(rate(strider, 'baby')).toBeGreaterThan(rate(strider, 'adult'));
  });

  test('cold blood heals more slowly', () => {
    const cold = change(strider, (d) => {
      d.blood = 'cold';
    });
    expect(rate(cold, 'adult')).toBeLessThan(rate(strider, 'adult'));
  });
});

/** Round numbers that are not the game's, so that each answer can be worked out by hand. */
describe('a wound worked out by hand', () => {
  const simple: HealthTuning = {
    health: {
      hardToughness: 0.4,
      skinToughness: 0.1,
      scaleToughness: 0.3,
      youngHealing: 2,
      elderHealing: 0.5,
      coldHealing: 0.8,
      healMinutes: 10,
      tendedHealing: 2,
      hungryHealing: 0.5,
      infectFrom: 0.3,
      infectMinutes: 4,
      cleanMinutes: 1,
      infectedHealing: 0.5,
      hurtPace: 0.4,
      infectedPace: 0.2,
    },
  };
  const hurt = injure(unhurt, 0.8, 0.25);
  const after = (
    minutes: number,
    from = hurt,
    { isTended = false, isFed = true, healing = 1 } = {},
  ) => {
    let wound = from;
    for (let second = 0; second < minutes * 60; second++)
      wound = passHealing(wound, 1, { isTended, isFed, healing }, simple);
    return wound;
  };

  test('half hard and thickly scaled turns away a half', () => {
    const design = change(strider, (d) => {
      for (const s of d.spine) s.hardness = 50;
      d.covering = { type: 'scales', thickness: 100 };
    });
    expect(toughnessOf(design, simple)).toBeCloseTo(0.5, 5);
    expect(toughnessOf(covered('skin', 50), simple)).toBeCloseTo(0.4 * 0.3 + 0.05, 5);
    expect(toughnessOf(covered('fur', 100), simple)).toBeCloseTo(0.4 * 0.3, 5);
  });

  test('toughness takes its share of a blow, and blows add up to no more than 1', () => {
    expect(hurt.hurt).toBeCloseTo(0.6, 5);
    expect(injure(hurt, 1, 0).hurt).toBe(1);
  });

  test('a small wound closes by itself and never turns bad', () => {
    const scratch = injure(unhurt, 0.2, 0);
    expect(after(1, scratch).hurt).toBeCloseTo(0.1, 5);
    expect(after(1, scratch).infection).toBe(0);
    expect(after(3, scratch)).toMatchObject({ hurt: 0, infection: 0 });
  });

  test('a neglected wound turns bad in 4 minutes and then heals half as fast', () => {
    expect(after(2).infection).toBeCloseTo(0.5, 5);
    expect(after(2).hurt).toBeLessThan(0.6);
    expect(after(5).infection).toBe(1);
    expect(after(1, { hurt: 0.6, infection: 1 }).hurt).toBeCloseTo(0.55, 5);
  });

  test('only a wound deeper than 0.3 turns bad', () => {
    const second = (force: number) =>
      passHealing(
        injure(unhurt, force, 0),
        1,
        { isTended: false, isFed: true, healing: 1 },
        simple,
      );
    expect(second(0.3).infection).toBe(0);
    expect(second(0.31).infection).toBeGreaterThan(0);
  });

  test('a longer cleaning time clears it more slowly', () => {
    const slow = { ...simple, health: { ...simple.health, cleanMinutes: 4 } };
    const tended = { isTended: true, isFed: true, healing: 1 };
    const cleaned = passHealing({ hurt: 0.6, infection: 1 }, 60, tended, slow);
    expect(cleaned.infection).toBeCloseTo(0.75, 5);
  });

  test('tending clears it in a minute and doubles the healing', () => {
    const bad = { hurt: 0.6, infection: 1 };
    expect(after(0.5, bad, { isTended: true }).infection).toBeCloseTo(0.5, 5);
    expect(after(2, bad, { isTended: true }).infection).toBe(0);
    expect(after(1, hurt, { isTended: true }).hurt).toBeCloseTo(0.4, 5);
  });

  test('going hungry or old blood slows the healing', () => {
    expect(after(1, hurt, { isFed: false }).hurt).toBeCloseTo(0.55, 5);
    expect(after(1, hurt, { healing: 0.5 }).hurt).toBeCloseTo(0.55, 5);
  });

  test('a long step ends the same as many short ones', () => {
    const living = { isTended: false, isFed: true, healing: 1 };
    const atOnce = passHealing(hurt, 420, living, simple);
    expect(atOnce.hurt).toBeCloseTo(after(7).hurt, 5);
    expect(atOnce.infection).toBeCloseTo(after(7).infection, 5);
    expect(passHealing(hurt, 1.5, living, simple).infection).toBeCloseTo(1.5 / 240, 5);
    expect(passHealing(hurt, 0, living, simple)).toEqual(hurt);
  });

  test('wounds tire it but never stop it, and all heal in the end', () => {
    expect(paceOfWound(unhurt, simple)).toBe(1);
    expect(paceOfWound({ hurt: 0.5, infection: 0 }, simple)).toBeCloseTo(0.8, 5);
    expect(paceOfWound({ hurt: 1, infection: 1 }, simple)).toBeCloseTo(0.4, 5);
    expect(after(40, { hurt: 1, infection: 1 })).toEqual(unhurt);
    const living = { isTended: false, isFed: true, healing: 1 };
    const closed = { hurt: 0, infection: 0.5 };
    expect(passHealing(closed, 0, living, simple)).toEqual(closed);
  });
});
