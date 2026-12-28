import { describe, expect, test } from 'vitest';
import type { Design } from '../design/format.ts';
import { change, tuning } from '../testing/bodies.ts';
import { strider } from '../testing/examples.ts';
import { type AgeTuning, ageAt, careAfter, lifeMinutes } from './age.ts';

const cold = change(strider, (d) => {
  d.blood = 'cold';
});
const life = (design: Design, weightKg = 70, care = 0) =>
  lifeMinutes(design, { dryWeightKg: weightKg }, care, tuning);

describe('how long it lives', () => {
  test('an ordinary creature that is looked after ordinarily gets about 45 minutes', () => {
    expect(life(strider)).toBeGreaterThan(40);
    expect(life(strider)).toBeLessThan(50);
  });

  test('bigger creatures and cold blood live longer', () => {
    expect(life(strider, 200)).toBeGreaterThan(life(strider, 30));
    expect(life(cold)).toBeGreaterThan(life(strider));
  });

  test('good care makes life longer and neglect makes it shorter', () => {
    expect(life(strider, 70, 1)).toBeGreaterThan(life(strider));
    expect(life(strider, 70, -1)).toBeLessThan(life(strider));
  });

  test('heart, lungs and gills do not change it', () => {
    const strong = change(strider, (d) => {
      Object.assign(d.organs, { heart: 100, lungs: 100, gills: 100 });
    });
    expect(life(strong)).toBe(life(strider));
  });

  test('even the smallest, most neglected creature has time to grow up', () => {
    const { babyMinutes, youngMinutes } = tuning.age;
    expect(life(strider, 0.01, -1)).toBeGreaterThan(babyMinutes + youngMinutes);
  });
});

/** Round numbers that are not the game's, so that each answer can be worked out by hand. */
const simple: AgeTuning = {
  age: {
    ordinaryLife: 40,
    ordinaryKg: 16,
    sizeLife: 0.5,
    coldLife: 1.5,
    careGain: 0.5,
    neglectLoss: 0.25,
    leastLife: 12,
    babyMinutes: 4,
    youngMinutes: 6,
    elderFrom: 0.75,
    hatchSize: 0.4,
    elderPace: 0.6,
    careMinutes: 10,
    neglectMinutes: 5,
  },
};

describe('a life worked out by hand', () => {
  const minutes = (kg: number, care: number, design: Design = strider) =>
    lifeMinutes(design, { dryWeightKg: kg }, care, simple);

  test('40 minutes at 16 kg, twice that at four times the weight', () => {
    expect(minutes(16, 0)).toBeCloseTo(40, 5);
    expect(minutes(64, 0)).toBeCloseTo(80, 5);
    expect(minutes(16, 0, cold)).toBeCloseTo(60, 5);
  });

  test('half as long again when cared for, a quarter less when neglected, never under 12', () => {
    expect(minutes(16, 1)).toBeCloseTo(60, 5);
    expect(minutes(16, 0.5)).toBeCloseTo(50, 5);
    expect(minutes(16, -1)).toBeCloseTo(30, 5);
    expect(minutes(0.01, -1)).toBe(12);
  });

  const at = (age: number) => ageAt(age, 40, simple);

  test('is a protected baby for 4 minutes, then young for 6, then adult, then an elder', () => {
    expect([0, 3.9, 4, 9.9, 10, 29.9, 30, 40].map((m) => at(m).stage)).toEqual([
      'baby',
      'baby',
      'young',
      'young',
      'adult',
      'adult',
      'elder',
      'elder',
    ]);
    expect([0, 4, 10, 30].map((m) => at(m).isProtected)).toEqual([true, false, false, false]);
  });

  test('grows from two fifths of its size to all of it by the end of youth', () => {
    expect(at(0).size).toBeCloseTo(0.4, 5);
    expect(at(5).size).toBeCloseTo(0.7, 5);
    expect(at(10).size).toBe(1);
    expect(at(39).size).toBe(1);
  });

  test('slows gently through old age', () => {
    expect(at(29).pace).toBe(1);
    expect(at(35).pace).toBeCloseTo(0.8, 5);
    expect(at(40).pace).toBeCloseTo(0.6, 5);
    expect(at(60).pace).toBeCloseTo(0.6, 5);
  });

  test('care builds up while it is well, falls while it is weak, and stays within bounds', () => {
    const after = (vigor: 'fine' | 'warned' | 'slow' | 'weak', care = 0, seconds = 60) =>
      careAfter(care, seconds, vigor, simple);
    expect(after('fine')).toBeCloseTo(0.1, 5);
    expect(after('warned', 0.5)).toBeCloseTo(0.5, 5);
    expect(after('slow')).toBeCloseTo(-0.2, 5);
    expect(after('weak')).toBeCloseTo(-0.2, 5);
    expect(after('fine', 0.95)).toBe(1);
    expect(after('weak', -0.95)).toBe(-1);
  });
});
