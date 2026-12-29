import { describe, expect, test } from 'vitest';
import type { Needs } from './needs.ts';
import {
  drink,
  eat,
  fullReserves,
  passTime,
  type Reserves,
  type ReservesTuning,
  vigorOf,
} from './reserves.ts';

/** Uses 10 energy and 1 litre a minute, and digests a full stomach of 100 in 20 seconds. */
const needs: Needs = {
  comfort: { low: 0, high: 30 },
  feels: 20,
  pace: 1,
  energyPerMinute: 10,
  energyFrom: { plants: 100, meat: 0, insects: 0, litter: 0, fish: 0 },
  digestSeconds: 20,
  mostEnergy: 100,
  mostWater: 5,
  mealMinutes: 10,
  waterPerMinute: 1,
  drinkMinutes: 5,
};
const tuning: ReservesTuning = {
  needs: {
    burn: 1,
    warmBurn: 1,
    brainBurn: 0,
    heartBurn: 0,
    shiver: 0,
    waterLoss: 1,
    warmWater: 1,
    lungWater: 0,
    scalesSave: 0,
    hotWater: 0,
    waterHeld: 1,
    movingBurn: 3,
    legBurn: 0,
    lungBurn: 0,
    senseBurn: 0,
  },
  reserves: {
    warnBelow: 0.2,
    starveMinutes: 10,
    parchMinutes: 5,
    recoverMinutes: 2,
    slowFrom: 0.3,
    weakFrom: 0.6,
    slowPace: 0.8,
    weakPace: 0.4,
    babyWeakest: 0.9,
  },
};
const full = fullReserves(needs);
const starving: Reserves = { ...full, energy: 0 };
const parched: Reserves = { ...full, water: 0 };

/** Lives a second at a time, as the server does. */
function after(minutes: number, from: Reserves, { isMoving = false, isProtected = false } = {}) {
  let reserves = from;
  for (let second = 0; second < minutes * 60; second++)
    reserves = passTime(reserves, needs, 1, { isMoving, isProtected }, tuning);
  return reserves;
}
const vigor = (reserves: Reserves) => vigorOf(reserves, needs, tuning.reserves).vigor;
const pace = (reserves: Reserves) => vigorOf(reserves, needs, tuning.reserves).pace;

describe('using up food and water', () => {
  test('a minute of rest uses a minute of energy and water', () => {
    const { energy, water } = after(1, full);
    expect(energy).toBeCloseTo(90, 5);
    expect(water).toBeCloseTo(4, 5);
  });

  test('moving uses three times the energy and the same water', () => {
    const { energy, water } = after(1, full, { isMoving: true });
    expect(energy).toBeCloseTo(70, 5);
    expect(water).toBeCloseTo(4, 5);
  });

  test('neither ever drops below nothing', () => {
    expect(after(12, full)).toMatchObject({ energy: 0, water: 0 });
  });
});

describe('eating and drinking', () => {
  test('a meal turns into energy little by little', () => {
    const fed = eat(starving, 50, needs);
    expect(fed.energy).toBe(0);
    const later = after(0.1, fed);
    expect(later.energy).toBeCloseTo(6 * 5 - 1, 5);
    expect(later.digesting).toBeCloseTo(20, 5);
    expect(after(1, fed)).toMatchObject({ digesting: 0 });
  });

  test('digests as much in one long step as in many short ones', () => {
    const fed = eat(starving, 100, needs);
    const resting = { isMoving: false, isProtected: false };
    expect(passTime(fed, needs, 4, resting, tuning).digesting).toBeCloseTo(80, 5);
  });

  test('a long step leaves it as weak as the same time in short ones', () => {
    const resting = { isMoving: false, isProtected: false };
    const atOnce = passTime(full, needs, 420, resting, tuning);
    const bySeconds = after(7, full);
    expect(atOnce.thirst).toBeCloseTo(bySeconds.thirst, 5);
    expect(atOnce.hunger).toBeCloseTo(bySeconds.hunger, 5);
    expect(atOnce.thirst).toBeLessThan(1);
  });

  test('part of a second digests and drinks its part, and no time changes nothing', () => {
    const resting = { isMoving: false, isProtected: false };
    const later = passTime(eat(starving, 100, needs), needs, 1.5, resting, tuning);
    expect(later.digesting).toBeCloseTo(100 - 1.5 * 5, 5);
    expect(later.water).toBeCloseTo(5 - 1.5 / 60, 5);
    const frail = { ...starving, hunger: 0.95 };
    const baby = { isMoving: false, isProtected: true };
    expect(passTime(frail, needs, 0, baby, tuning)).toEqual(frail);
  });

  test('it cannot eat more than its stomach holds', () => {
    expect(eat({ ...full, energy: 70 }, 50, needs).digesting).toBeCloseTo(30, 5);
    expect(eat({ ...full, energy: 40, digesting: 50 }, 50, needs).digesting).toBeCloseTo(60, 5);
  });

  test('a drink fills it up', () => {
    expect(drink(parched, needs).water).toBe(5);
  });
});

describe('going without', () => {
  test('hunger only starts to weaken it when nothing is left', () => {
    expect(after(5, { ...full, water: 1000 }).hunger).toBe(0);
    expect(after(5, { ...starving, water: 1000 }).hunger).toBeCloseTo(0.5, 5);
  });

  test('thirst weakens it sooner than hunger', () => {
    expect(after(2.5, parched).thirst).toBeCloseTo(0.5, 5);
    expect(after(2.5, parched).hunger).toBe(0);
  });

  test('a neglected creature is warned, slows, weakens and only then dies', () => {
    const seen = [5, 2, 4, 7, 9.9, 10.1].map((minutes, i) =>
      i === 0 ? vigor(full) : vigor({ ...after(minutes, { ...starving, water: 1000 }), water: 5 }),
    );
    expect(seen).toEqual(['fine', 'warned', 'slow', 'weak', 'weak', 'dead']);
  });

  test('the first warning comes while a fifth is still left', () => {
    expect(vigor({ ...full, energy: 20 })).toBe('fine');
    expect(vigor({ ...full, energy: 19 })).toBe('warned');
    expect(vigor({ ...full, water: 1.1 })).toBe('fine');
    expect(vigor({ ...full, water: 0.9 })).toBe('warned');
  });

  test('food still being digested counts, so the warning stops as soon as it eats', () => {
    expect(vigor({ ...full, energy: 5, digesting: 50 })).toBe('fine');
  });

  test('a warning costs no speed, but each step after it does', () => {
    expect(pace(full)).toBe(1);
    expect(pace(starving)).toBe(1);
    expect(pace({ ...full, hunger: 0.3 })).toBe(0.8);
    expect(pace({ ...full, thirst: 0.6 })).toBe(0.4);
    expect(pace({ ...full, thirst: 1 })).toBe(0);
  });

  test('the worse of hunger and thirst decides', () => {
    expect(vigor({ ...full, hunger: 0.7, thirst: 0.1 })).toBe('weak');
    expect(vigor({ ...full, hunger: 0.1, thirst: 0.7 })).toBe('weak');
  });

  test('a creature that is recovering is still warned until it is well', () => {
    expect(vigor({ ...full, hunger: 0.1 })).toBe('warned');
  });
});

describe('care reverses it', () => {
  test('a creature close to death looks better within a minute of a meal, and is well in two', () => {
    const fed = eat({ ...starving, hunger: 0.95 }, 100, needs);
    expect(vigor(after(1, fed))).toBe('slow');
    expect(after(2, fed).hunger).toBe(0);
  });

  test('a drink cures thirst, but not hunger', () => {
    const weak = { ...starving, water: 0, hunger: 0.5, thirst: 0.95 };
    const { hunger, thirst } = after(1, drink(weak, needs));
    expect(thirst).toBeCloseTo(0.45, 5);
    expect(hunger).toBeGreaterThan(0.5);
  });

  test('nothing brings back a creature that has died', () => {
    const dead = { ...full, hunger: 1 };
    expect(after(5, dead).hunger).toBe(1);
    expect(after(5, { ...full, thirst: 1 }).thirst).toBe(1);
  });
});

test('a protected baby weakens but never dies of hunger or thirst', () => {
  const baby = after(30, { ...starving, water: 0 }, { isProtected: true });
  expect(baby).toMatchObject({ hunger: 0.9, thirst: 0.9 });
  expect(vigor(baby)).toBe('weak');
});
