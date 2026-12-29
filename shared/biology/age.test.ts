import { describe, expect, test } from 'vitest';
import type { Design } from '../design/format.ts';
import { change, tuning } from '../testing/bodies.ts';
import { strider } from '../testing/examples.ts';
import {
  type AgeTuning,
  ageAt,
  type Condition,
  conditionOf,
  lifeMinutes,
  livedAfter,
  speedAtAge,
} from './age.ts';
import { unhurt, type Wound } from './health.ts';
import type { Needs } from './needs.ts';
import { fullReserves, type Reserves } from './reserves.ts';

const cold = change(strider, (d) => {
  d.blood = 'cold';
});
const life = (design: Design, weightKg = 70, condition: Condition = 'peckish') =>
  lifeMinutes(design, { dryWeightKg: weightKg }, condition, tuning);

describe('how long it lives', () => {
  test('bigger creatures and cold blood live longer', () => {
    expect(life(strider, 200)).toBeGreaterThan(life(strider, 30));
    expect(life(cold)).toBeGreaterThan(life(strider));
  });

  test('a thriving creature lives longer, and a suffering one shorter', () => {
    expect(life(strider, 70, 'thriving')).toBeGreaterThan(life(strider));
    expect(life(strider, 70, 'suffering')).toBeLessThan(life(strider));
  });

  test('heart, lungs and gills do not change it', () => {
    const strong = change(strider, (d) => {
      Object.assign(d.organs, { heart: 100, lungs: 100, gills: 100 });
    });
    expect(life(strong)).toBe(life(strider));
  });

  test('even the smallest, most neglected creature has time to grow up', () => {
    const { babyMinutes, youngMinutes } = tuning.age;
    expect(life(strider, 0.01, 'suffering')).toBeGreaterThan(babyMinutes + youngMinutes);
  });
});

/** Round numbers that are not the game's, so that each answer can be worked out by hand. */
const simple: AgeTuning & Pick<typeof tuning, 'reserves'> = {
  age: {
    thrivingLife: 60,
    peckishLife: 40,
    sufferingLife: 30,
    contentAbove: 0.5,
    ordinaryKg: 16,
    sizeLife: 0.5,
    coldLife: 1.5,
    leastLife: 12,
    babyMinutes: 4,
    youngMinutes: 6,
    elderFrom: 0.75,
    hatchSize: 0.4,
    elderPace: 0.6,
  },
  reserves: { ...tuning.reserves, warnBelow: 0.2, slowFrom: 0.3 },
};

describe('a life worked out by hand', () => {
  const minutes = (kg: number, condition: Condition, design: Design = strider) =>
    lifeMinutes(design, { dryWeightKg: kg }, condition, simple);

  test('40 minutes at 16 kg, twice that at four times the weight', () => {
    expect(minutes(16, 'peckish')).toBeCloseTo(40, 5);
    expect(minutes(64, 'peckish')).toBeCloseTo(80, 5);
    expect(minutes(16, 'peckish', cold)).toBeCloseTo(60, 5);
  });

  test('60 thriving, 30 suffering, never under 12', () => {
    expect(minutes(16, 'thriving')).toBeCloseTo(60, 5);
    expect(minutes(16, 'suffering')).toBeCloseTo(30, 5);
    expect(minutes(0.01, 'suffering')).toBe(12);
  });

  const body = { dryWeightKg: 16 };
  const live = (lived: number, spell: [Condition, number]) =>
    livedAfter(lived, strider, body, spell[1] * 60, spell[0], simple);

  test('each minute uses its share of a life', () => {
    expect(live(0, ['peckish', 10])).toBeCloseTo(0.25, 5);
    expect(live(0.25, ['suffering', 3])).toBeCloseTo(0.35, 5);
    expect(live(0, ['thriving', 6])).toBeCloseTo(0.1, 5);
  });

  test('a spell costs the same early and late, and later care makes up for it gradually', () => {
    const spells: [Condition, number][] = [
      ['suffering', 6],
      ['thriving', 30],
    ];
    const early = spells.reduce(live, 0);
    const late = [...spells].reverse().reduce(live, 0);
    expect(early).toBeCloseTo(late, 10);
    expect(early).toBeCloseTo(0.2 + 0.5, 5);
  });

  const needs = { mostEnergy: 100, mostWater: 5 } as Needs;
  const full = fullReserves(needs);
  const condition = (reserves: Partial<Reserves>, wound: Wound = unhurt) =>
    conditionOf({ ...full, ...reserves }, needs, wound, simple);

  test('thrives while more than half full of both, is peckish below, and suffers when slowed', () => {
    expect(condition({})).toBe('thriving');
    expect(condition({ energy: 50 })).toBe('thriving');
    expect(condition({ energy: 49 })).toBe('peckish');
    expect(condition({ water: 2.4 })).toBe('peckish');
    expect(condition({ energy: 20, digesting: 40 })).toBe('thriving');
    expect(condition({ hunger: 0.1 })).toBe('peckish');
    expect(condition({ hunger: 0.3 })).toBe('suffering');
    expect(condition({ thirst: 0.9 })).toBe('suffering');
  });

  test('a wound that has turned bad stops it thriving, and a clean one does not', () => {
    expect(condition({}, { hurt: 0.5, infection: 0.9 })).toBe('thriving');
    expect(condition({}, { hurt: 0.5, infection: 1 })).toBe('peckish');
    expect(condition({ hunger: 0.5 }, { hurt: 0.5, infection: 1 })).toBe('suffering');
  });

  const at = (age: number, lived: number) => ageAt(age, lived, simple);

  test('is a protected baby for 4 minutes, then young for 6, then adult', () => {
    expect([0, 3.9, 4, 9.9, 10].map((m) => at(m, 0.1).stage)).toEqual([
      'baby',
      'baby',
      'young',
      'young',
      'adult',
    ]);
    expect([0, 4, 10].map((m) => at(m, 0.1).isProtected)).toEqual([true, false, false]);
  });

  test('is an elder from three quarters of its life, and it ends when all is used', () => {
    expect(at(20, 0.74).stage).toBe('adult');
    expect(at(20, 0.75).stage).toBe('elder');
    expect([0.99, 1, 1.1].map((lived) => at(50, lived).isOver)).toEqual([false, true, true]);
  });

  test('grows from two fifths of its size to all of it by the end of youth', () => {
    expect(at(0, 0).size).toBeCloseTo(0.4, 5);
    expect(at(5, 0).size).toBeCloseTo(0.7, 5);
    expect(at(10, 0).size).toBe(1);
    expect(at(39, 0).size).toBe(1);
  });

  test('runs more slowly while small, by the square root of its size', () => {
    expect([at(0, 0).pace, at(5, 0).pace, at(10, 0).pace]).toEqual([
      expect.closeTo(Math.sqrt(0.4), 5),
      expect.closeTo(Math.sqrt(0.7), 5),
      1,
    ]);
  });

  test('is never made slower than the slowest useful pace', () => {
    const slowest = tuning.bodyMovement.slowestPace;
    expect(speedAtAge(2, { pace: 0.5 }, tuning)).toBe(1);
    expect(speedAtAge(slowest * 1.2, { pace: 0.5 }, tuning)).toBe(slowest);
  });

  test('slows gently through old age', () => {
    expect(at(30, 0.7).pace).toBe(1);
    expect(at(30, 0.875).pace).toBeCloseTo(0.8, 5);
    expect(at(30, 1).pace).toBeCloseTo(0.6, 5);
    expect(at(30, 1.5).pace).toBeCloseTo(0.6, 5);
  });
});
