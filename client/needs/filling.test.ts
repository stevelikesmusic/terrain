import { describe, expect, test } from 'vitest';
import { callsOut, filling } from './filling.ts';

const water = (left: number, drinking: boolean) => ({ left, low: left < 0.25, drinking });

describe('the drop', () => {
  test('shows what the server says while nothing is being drunk', () => {
    const shown = filling(2);
    expect(shown(water(0.4, false), 10)).toBe(0.4);
    expect(shown(water(0.3, false), 11)).toBe(0.3);
  });

  test('fills bit by bit while the creature drinks, and is full when the drink is over', () => {
    const shown = filling(2);
    expect(shown(water(0.2, true), 10)).toBeCloseTo(0.2);
    expect(shown(water(0.19, true), 11)).toBeCloseTo(0.6);
    expect(shown(water(0.18, true), 12)).toBeCloseTo(1);
    expect(shown(water(0.18, true), 13)).toBe(1);
    expect(shown(water(0.999, false), 13.1)).toBe(0.999);
  });

  test('goes back to what the server says when the drink is broken off', () => {
    const shown = filling(2);
    shown(water(0.2, true), 10);
    shown(water(0.2, true), 11);
    expect(shown(water(0.19, false), 11.5)).toBe(0.19);
    // And the next drink starts from what there is then.
    expect(shown(water(0.1, true), 20)).toBeCloseTo(0.1);
  });
});

describe('the drop calls for attention', () => {
  test('while water is low and nothing is being drunk, also again after a drink is broken off', () => {
    expect(callsOut(water(0.1, false))).toBe(true);
    expect(callsOut(water(0.1, true))).toBe(false);
    expect(callsOut(water(0.1, false))).toBe(true);
    expect(callsOut(water(0.6, false))).toBe(false);
  });
});
