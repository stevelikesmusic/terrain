import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import type { Food } from '@terrain/shared/protocol/messages.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { strider } from '@terrain/shared/testing/examples.ts';
import { FOOD_KINDS, foodPlantsOf } from '@terrain/shared/world/food-plants.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, test } from 'vitest';
import map from '../../shared/world/valley.json' with { type: 'json' };
import { Living, type SavedFood, type SavedWater } from './living.ts';

const ME = 1;
const FRIEND = 2;
const plants = foodPlantsOf(theValley());
const first = (kind: string) => plants.findIndex((plant) => plant.kind === kind);
/** Thirst has its own tests. Here water lasts practically for ever, so that only hunger slows anyone. */
const watered = { ...tuning, drinking: { ...tuning.drinking, lastsLonger: 1e6 } };

/** A world with one creature, or two, that the test puts where it wants, and lets time pass for. */
function world(design: Design = starter, saved?: { water?: SavedWater; food?: SavedFood }) {
  let now = 0;
  const living = new Living(watered, () => now);
  living.join(ME, design, saved?.water, saved?.food);
  const creatures = new Map<number, { place: Place; confirmed: number }>([
    [ME, { place: { x: 0, z: 0, heading: 0 }, confirmed: 0 }],
  ]);
  const at = creatures.get(ME) as { place: Place; confirmed: number };
  const pass = (seconds: number, eachTick = () => {}) => {
    for (let done = 0; done < seconds - 1e-9; done += 0.1) {
      now += 100;
      eachTick();
      living.tick(0.1, (id) => creatures.get(id));
    }
  };
  const food = (id = ME) => living.seen(id).food as Food;
  const passUntil = (isSo: () => boolean, eachTick = () => {}) => {
    let seconds = 0;
    for (; !isSo() && seconds < 3600; seconds++) pass(1, eachTick);
    return seconds;
  };
  /** Puts a creature in front of this plant, as near as a child would walk. */
  const walkUpTo = (number: number, id = ME) => {
    const { x, z } = plants[number] as (typeof plants)[number];
    const one = creatures.get(id) as { place: Place; confirmed: number };
    one.place = { x: x - living.eatReachOf(id) + 0.1, z, heading: Math.PI / 2 };
  };
  const eat = (id = ME) => {
    living.eat(id, creatures.get(id)?.confirmed ?? 0);
    pass(0.1);
  };
  /** Eats a whole helping. */
  const helping = () => {
    eat();
    pass(tuning.eating.seconds);
  };
  const friend = () => {
    living.join(FRIEND, design, saved?.water, saved?.food);
    creatures.set(FRIEND, { place: { x: 0, z: 0, heading: 0 }, confirmed: 0 });
  };
  const fruitOn = (number: number) =>
    living.seen(ME).picked?.find(([plant]) => plant === number)?.[1].length ?? tuning.eating.fruit;
  /** Time passes in the valley while nobody is there. */
  const away = (minutes: number) => {
    now += minutes * 60_000;
  };
  const share = () => living.paceShare(ME);
  return {
    living,
    at,
    pass,
    passUntil,
    food,
    walkUpTo,
    eat,
    helping,
    friend,
    fruitOn,
    away,
    share,
  };
}

/** A creature that has had nothing for a while. */
const hungry = { food: { share: 0.1, digesting: 0, hunger: 0 } };
const WEEK = 7 * 24 * 60;

describe('a creature gets hungry', () => {
  test('and is warned first, then slow, then weak, and no worse however long it goes on', () => {
    const one = world();
    expect(one.food()).toEqual({ left: 1, low: false, full: true });
    one.passUntil(() => one.food().low);
    expect(one.share()).toBe(1);
    one.passUntil(() => one.share() < 1);
    expect(one.food().left).toBe(0);
    expect(one.share()).toBe(tuning.reserves.slowPace);
    one.passUntil(() => one.share() < tuning.reserves.slowPace);
    one.pass(600);
    expect(one.share()).toBe(tuning.reserves.weakPace);
  });

  test('about nine minutes after a meal, walking half of the time', () => {
    const one = world();
    let ticks = 0;
    const walkHalf = () => {
      if (Math.floor(ticks++ / 100) % 2 === 0)
        one.at.place = { ...one.at.place, x: (ticks % 2) / 10 };
    };
    const seconds = one.passUntil(() => one.food().low, walkHalf);
    expect(seconds).toBeGreaterThan(8 * 60);
    expect(seconds).toBeLessThan(10 * 60);
  });

  test('sooner when it moves than when it rests', () => {
    const [resting, moving] = [world(), world()];
    let x = 0;
    resting.pass(300);
    moving.pass(300, () => {
      x += 0.2;
      moving.at.place = { ...moving.at.place, x: x % 1 };
    });
    expect(moving.food().left).toBeLessThan(resting.food().left - 0.2);
  });

  test('keeps the same share of food in a new body', () => {
    const one = world();
    one.pass(300);
    const { left } = one.food();
    one.living.join(ME, strider);
    expect(one.food().left).toBe(left);
  });
});

describe('a creature eats', () => {
  test.each(FOOD_KINDS)('a helping of %s, which shows at once and takes a moment', (kind) => {
    const one = world(starter, hungry);
    const plant = first(kind);
    one.walkUpTo(plant);
    one.eat();
    expect(one.food()).toMatchObject({ eating: plant, low: true });
    one.pass(tuning.eating.seconds);
    expect(one.food().eating).toBeUndefined();
    expect(one.food().left).toBeGreaterThan(0.5);
    expect(one.food().low).toBe(false);
    expect(one.fruitOn(plant)).toBe(tuning.eating.fruit - 1);
  });

  test('again until its stomach is full, and then leaves the fruit on the plant', () => {
    const one = world(starter, hungry);
    one.walkUpTo(0);
    one.helping();
    one.helping();
    expect(one.food().full).toBe(true);
    one.helping();
    expect(one.fruitOn(0)).toBe(tuning.eating.fruit - 2);
  });

  test('and is no longer slowed, once it has had time to recover', () => {
    const one = world(starter, { food: { share: 0, digesting: 0, hunger: 0.5 } });
    expect(one.food().left).toBe(0);
    one.walkUpTo(0);
    one.helping();
    one.pass(tuning.reserves.recoverMinutes * 60);
    expect(one.share()).toBe(1);
  });

  test('nothing with its back to the plant, or from too far off', () => {
    const one = world(starter, hungry);
    one.walkUpTo(0);
    one.at.place = { ...one.at.place, heading: -Math.PI / 2 };
    one.eat();
    expect(one.food().eating).toBeUndefined();
    one.at.place = { ...one.at.place, heading: Math.PI / 2, x: one.at.place.x - 1 };
    one.eat();
    expect(one.food().eating).toBeUndefined();
  });

  test('nothing when it moves away before it is done, and the fruit stays', () => {
    const one = world(starter, hungry);
    one.walkUpTo(0);
    one.eat();
    one.at.place = { ...one.at.place, x: one.at.place.x - 0.5 };
    one.pass(tuning.eating.seconds);
    expect(one.food().eating).toBeUndefined();
    expect(one.food().left).toBeLessThan(0.2);
    expect(one.fruitOn(0)).toBe(tuning.eating.fruit);
  });

  test('on a slow link, once the steps it walked to the plant with have been taken', () => {
    const one = world(starter, hungry);
    one.living.eat(ME, 20);
    one.pass(0.5);
    expect(one.food().eating).toBeUndefined();
    one.walkUpTo(0);
    one.at.confirmed = 20;
    one.pass(0.1);
    expect(one.food().eating).toBe(0);
  });
});

describe('what was eaten', () => {
  /** Eats every fruit off the first plant, getting hungry again in between. */
  function pickClean() {
    const one = world(starter, hungry);
    one.walkUpTo(0);
    for (let i = 0; i < tuning.eating.fruit; i++) {
      one.living.leave(ME);
      one.living.join(ME, starter, undefined, hungry.food);
      one.helping();
    }
    expect(one.fruitOn(0)).toBe(0);
    return one;
  }

  test('is gone for a while, and then grows back, also while nobody is there', () => {
    const one = pickClean();
    one.living.leave(ME);
    one.away(tuning.eating.regrowMinutes - 1);
    one.living.join(ME, starter, undefined, hungry.food);
    one.eat();
    expect(one.food().eating).toBeUndefined();
    // With no fruit to be had, it grazes beside the plant meanwhile.
    one.pass(tuning.browsing.seconds * tuning.browsing.mostBites);
    one.away(2);
    expect(one.fruitOn(0)).toBe(tuning.eating.fruit);
    one.eat();
    expect(one.food().eating).toBe(0);
  });

  test('cannot be had by two at once when it is the last of it', () => {
    const one = world(starter, hungry);
    one.walkUpTo(0);
    for (let i = 1; i < tuning.eating.fruit; i++) {
      one.helping();
      one.living.leave(ME);
      one.living.join(ME, starter, undefined, hungry.food);
    }
    expect(one.fruitOn(0)).toBe(1);
    one.friend();
    one.walkUpTo(0, FRIEND);
    one.living.eat(ME, 0);
    one.eat(FRIEND);
    // The one who asked first has it, and the other is not let at it.
    expect(one.food(ME).eating).toBe(0);
    expect(one.food(FRIEND).eating).toBeUndefined();
    one.pass(tuning.eating.seconds);
    const got = [ME, FRIEND].filter((id) => one.food(id).left > 0.5);
    expect(got).toHaveLength(1);
    expect(one.food(ME).eating ?? one.food(FRIEND).eating).toBeUndefined();
    expect(one.fruitOn(0)).toBe(0);
    one.away(WEEK);
    expect(one.fruitOn(0)).toBe(tuning.eating.fruit);
  });
});

describe('hunger beside thirst', () => {
  test('slows a creature no more than the worse of the two', () => {
    const one = world(starter, {
      water: { share: 0, thirst: 0.3 },
      food: { share: 0, digesting: 0, hunger: 0.3 },
    });
    expect(one.share()).toBe(tuning.reserves.slowPace);
  });

  test('has a mouth for one thing at a time: by the water next to a plant, eating ends a drink', () => {
    const pond = map.ponds[0] as (typeof map.ponds)[number];
    const near = plants.findIndex(
      (plant) =>
        plant.kind === 'lanternpod' &&
        Math.hypot(plant.x - pond.x, plant.z - pond.z) < pond.radius + 8,
    );
    const { x, z } = plants[near] as (typeof plants)[number];
    const one = world(starter, { ...hungry, water: { share: 0.1, thirst: 0 } });
    const away = Math.hypot(pond.x - x, pond.z - z);
    // Facing the pond, with the plant underfoot.
    one.at.place = { x, z, heading: Math.atan2((pond.x - x) / away, (pond.z - z) / away) };
    one.living.drink(ME, 0);
    one.pass(0.1);
    expect(one.living.seen(ME).water?.drinking).toBe(true);
    one.eat();
    expect(one.food().eating).toBe(near);
    expect(one.living.seen(ME).water?.drinking).toBe(false);
    one.living.drink(ME, 0);
    one.pass(0.1);
    expect(one.food().eating).toBeUndefined();
  });

  test('comes back the next day as it left', () => {
    const before = world(starter, hungry);
    before.walkUpTo(0);
    before.helping();
    before.pass(30);
    const after = world(starter, { food: before.living.savedFood(ME) as SavedFood });
    expect(after.food()).toEqual(before.food());
  });
});
