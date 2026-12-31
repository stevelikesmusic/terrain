import { starter } from '@terrain/shared/design/starter.ts';
import { waterInReach } from '@terrain/shared/movement/water-in-reach.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import type { Water } from '@terrain/shared/protocol/messages.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { strider } from '@terrain/shared/testing/examples.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, test } from 'vitest';
import map from '../../shared/world/valley.json' with { type: 'json' };
import { Living, type SavedWater } from './living.ts';

const ME = 1;
const { waterAt } = theValley();

/** A creature that the test puts where it wants, and lets time pass for. */
function creature(design = starter, saved?: SavedWater) {
  const living = new Living(tuning);
  living.join(ME, design, saved);
  const at = { place: { x: -168, z: 32, heading: 0 } as Place, confirmed: 0 };
  const pass = (seconds: number) => {
    for (let done = 0; done < seconds - 1e-9; done += 0.1) living.tick(0.1, () => at);
  };
  const water = () => living.seen(ME).water as Water;
  /** Passes time until this is so, and returns how long that took. */
  const passUntil = (isSo: () => boolean) => {
    let seconds = 0;
    for (; !isSo() && seconds < 3600; seconds++) pass(1);
    return seconds;
  };
  const drink = () => {
    living.drink(ME, at.confirmed);
    pass(0.1);
  };
  return { living, at, pass, passUntil, water, drink, share: () => living.paceShare(ME) };
}

/** A place on the bank that is west of this water. */
function bankOf({ x, z }: { x: number; z: number }, halfWidth: number): Place {
  let east = x - halfWidth - 15;
  while (!waterAt(east, z)) east += 0.25;
  return { x: east - 0.5, z, heading: Math.PI / 2 };
}

const pond = map.ponds[0] as (typeof map.ponds)[number];
const course = map.river.course;
const river = course[Math.floor(course.length / 2)] as (typeof course)[number];
const points = map.stream.points;
const stream = points[Math.floor(points.length / 2)] as (typeof points)[number];
const banks = [
  ['at the river', bankOf(river, map.river.halfWidth)],
  ['at the stream', bankOf(stream, map.stream.halfWidth)],
  ['at a pond', bankOf(pond, pond.radius)],
  ['while swimming in a pond', { x: pond.x, z: pond.z, heading: 0 }],
] as const;

describe('a creature gets thirsty', () => {
  test('and is warned first, then slow, then weak, and no worse however long it goes on', () => {
    const one = creature();
    expect(one.water()).toEqual({ left: 1, low: false, drinking: false });
    one.passUntil(() => one.water().low);
    expect(one.water().left).toBeGreaterThan(0.15);
    expect(one.share()).toBe(1);
    one.passUntil(() => one.share() < 1);
    expect(one.water().left).toBe(0);
    expect(one.share()).toBe(tuning.reserves.slowPace);
    one.passUntil(() => one.share() < tuning.reserves.slowPace);
    one.pass(600);
    expect(one.share()).toBe(tuning.reserves.weakPace);
  });

  test('has a drink that lasts longer in the game than by the biology, and weakens no slower', () => {
    const times = (lastsLonger: number) => {
      const living = new Living({ ...tuning, drinking: { ...tuning.drinking, lastsLonger } });
      living.join(ME, starter);
      const at = { place: { x: -168, z: 32, heading: 0 }, confirmed: 0 };
      const secondsUntil = (isSo: () => boolean) => {
        let seconds = 0;
        for (; !isSo() && seconds < 3600; seconds++) living.tick(1, () => at);
        return seconds;
      };
      return {
        toEmpty: secondsUntil(() => living.seen(ME).water?.left === 0),
        thenToSlow: secondsUntil(() => living.paceShare(ME) < 1),
      };
    };
    const [once, thrice] = [times(1), times(3)];
    expect(thrice.toEmpty / once.toEmpty).toBeCloseTo(3, 1);
    expect(thrice.thenToSlow).toBeCloseTo(once.thenToSlow, -1);
  });

  test.each(banks)('and drinks %s, and recovers as time passes', (_, place) => {
    const one = creature();
    one.pass(600);
    one.at.place = place;
    one.drink();
    expect(one.water()).toMatchObject({ drinking: true, left: 0 });
    one.pass(tuning.drinking.seconds);
    expect(one.water().drinking).toBe(false);
    expect(one.water().left).toBeGreaterThan(0.95);
    expect(one.water().low).toBe(false);
    expect(one.share()).toBeLessThan(1);
    one.pass(tuning.reserves.recoverMinutes * 60);
    expect(one.share()).toBe(1);
  });

  test('takes a moment to drink', () => {
    const one = creature();
    one.pass(60);
    one.at.place = banks[0][1];
    const before = one.water().left;
    one.drink();
    one.pass(tuning.drinking.seconds - 0.5);
    expect(one.water().left).toBeLessThan(before);
  });

  test.each(banks.slice(0, 3))('cannot drink %s with its back to the water', (_, place) => {
    const one = creature();
    one.pass(60);
    one.at.place = { ...place, heading: -Math.PI / 2 };
    one.drink();
    expect(one.water().drinking).toBe(false);
  });

  test('cannot drink on dry land', () => {
    const one = creature();
    one.pass(60 * tuning.drinking.lastsLonger);
    expect(waterInReach(one.at.place, one.living.reachOf(ME))).toBe(false);
    one.drink();
    expect(one.water().drinking).toBe(false);
    one.pass(tuning.drinking.seconds + 1);
    expect(one.water().left).toBeLessThan(0.6);
  });

  test('stops drinking when it moves away, and has got nothing from it', () => {
    const one = creature();
    one.pass(60 * tuning.drinking.lastsLonger);
    one.at.place = banks[0][1];
    one.drink();
    one.at.place = { ...one.at.place, x: one.at.place.x - 0.5 };
    one.pass(0.1);
    expect(one.water().drinking).toBe(false);
    one.pass(tuning.drinking.seconds);
    expect(one.water().left).toBeLessThan(0.6);
  });

  test('goes on drinking while it only shifts a little', () => {
    const one = creature();
    one.pass(60);
    one.at.place = banks[0][1];
    one.drink();
    one.at.place = { ...one.at.place, x: one.at.place.x - 0.1 };
    one.pass(tuning.drinking.seconds);
    expect(one.water().left).toBeGreaterThan(0.95);
  });

  test('on a slow link, begins when the steps it walked to the water with have been taken', () => {
    const one = creature();
    one.pass(60);
    one.living.drink(ME, 20);
    one.pass(0.5);
    expect(one.water().drinking).toBe(false);
    one.at.place = banks[0][1];
    one.at.confirmed = 20;
    one.pass(0.1);
    expect(one.water().drinking).toBe(true);
  });

  test('forgets a drink it asked for when it comes back on a new connection, where steps count anew', () => {
    const one = creature();
    one.living.drink(ME, 20);
    one.living.join(ME, starter);
    one.at.place = banks[0][1];
    one.at.confirmed = 25;
    one.pass(0.1);
    expect(one.water().drinking).toBe(false);
  });

  test('keeps its water while it is away, and comes back the next day as it left', () => {
    const before = creature();
    before.pass(100);
    const after = creature(starter, before.living.saved(ME));
    expect(after.water()).toEqual(before.water());
  });

  test('keeps the same share of water in a new body', () => {
    const before = creature();
    before.pass(60);
    const left = before.water().left;
    before.living.join(ME, strider);
    expect(before.water().left).toBe(left);
  });

  test('is gone from the count when it leaves', () => {
    const one = creature();
    one.living.leave(ME);
    expect(one.living.saved(ME)).toBeUndefined();
    one.pass(1);
  });

  test('reaches further with a longer front', () => {
    const one = creature();
    expect(one.living.reachOf(ME)).toBeGreaterThan(tuning.drinking.reachMetres);
  });

  test('as a baby, reaches less far, and has a drink that lasts less long but never none', () => {
    const minutesOfWater = (size: number) => {
      const one = creature();
      Object.assign(one.at, { size });
      return one.passUntil(() => one.water().left === 0) / 60;
    };
    const [baby, grown] = [minutesOfWater(0.35), minutesOfWater(1)];
    expect(baby).toBeLessThan(grown);
    // Long enough to play, and not only to drink.
    expect(baby).toBeGreaterThan(2);

    const small = creature();
    const place = banks[0][1];
    const drinksFrom = (metres: number, size: number) => {
      small.at.place = { ...place, x: place.x + 0.5 - metres };
      Object.assign(small.at, { size });
      small.drink();
      return small.water().drinking;
    };
    const reach = small.living.reachOf(ME);
    expect(drinksFrom(reach * 0.8, 0.35)).toBe(false);
    expect(drinksFrom(reach * 0.3, 0.35)).toBe(true);
  });

  test('keeps the same share of water while it grows', () => {
    const one = creature();
    Object.assign(one.at, { size: 0.35 });
    one.pass(60);
    const { left } = one.water();
    Object.assign(one.at, { size: 0.36 });
    one.pass(0.1);
    expect(one.water().left).toBeCloseTo(left, 2);
  });
});
