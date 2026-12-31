import { describe, expect, test } from 'vitest';
import { offer } from './offer.ts';

const water = (left: number, drinking = false) => ({ left, low: left < 0.25, drinking });
const food = (left: number, more: object = {}) => ({
  left,
  low: left < 0.25,
  full: left >= 0.9,
  ...more,
});
const by = (isNearWater: boolean, isNearFood: boolean) => ({ isNearWater, isNearFood });

describe('the one button', () => {
  test('offers to drink by water, and to eat in front of a plant', () => {
    const now = { water: water(0.5), food: food(0.5) };
    expect(offer({ ...now, ...by(true, false) })).toBe('drink');
    expect(offer({ ...now, ...by(false, true) })).toBe('eat');
    expect(offer({ ...now, ...by(false, false) })).toBeUndefined();
  });

  test('offers what the creature needs more where both are in reach', () => {
    expect(offer({ water: water(0.2), food: food(0.6), ...by(true, true) })).toBe('drink');
    expect(offer({ water: water(0.6), food: food(0.2), ...by(true, true) })).toBe('eat');
  });

  test('offers nothing that the creature has enough of, and then the other', () => {
    expect(offer({ water: water(0.99), food: food(0.95), ...by(true, true) })).toBeUndefined();
    expect(offer({ water: water(0.99), food: food(0.6), ...by(true, true) })).toBe('eat');
    expect(offer({ water: water(0.5), food: food(0.95), ...by(true, true) })).toBe('drink');
  });

  test('offers grass and leaves only to a creature that is getting hungry', () => {
    const browse = { ...by(false, false), isNearBrowse: true };
    const peckish = food(0.5, { peckish: true });
    expect(offer({ water: water(0.99), food: peckish, ...browse })).toBe('graze');
    expect(
      offer({ water: water(0.99), food: food(0.7, { peckish: false }), ...browse }),
    ).toBeUndefined();
    expect(offer({ water: water(0.2), food: peckish, ...browse, isNearWater: true })).toBe('drink');
  });

  test('shows the fruit where there is fruit, and leaves only where there is none', () => {
    const now = { water: water(0.99), food: food(0.5, { peckish: true }), isNearBrowse: true };
    expect(offer({ ...now, ...by(false, true) })).toBe('eat');
    expect(offer({ ...now, ...by(false, false) })).toBe('graze');
  });

  test('is away while the creature grazes', () => {
    const grazing = food(0.5, { peckish: true, browsing: { of: 'grass', at: 1 } });
    const now = { water: water(0.5), food: grazing, ...by(true, true), isNearBrowse: true };
    expect(offer(now)).toBeUndefined();
  });

  test('is away while the creature eats or drinks', () => {
    const near = by(true, true);
    expect(offer({ water: water(0.2, true), food: food(0.1), ...near })).toBeUndefined();
    expect(offer({ water: water(0.2), food: food(0.1, { eating: 3 }), ...near })).toBeUndefined();
  });

  test('is away until the server has said how the creature is', () => {
    expect(offer({ water: undefined, food: undefined, ...by(true, true) })).toBeUndefined();
  });
});
