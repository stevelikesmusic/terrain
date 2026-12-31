import { starter } from '@terrain/shared/design/starter.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import type { Food } from '@terrain/shared/protocol/messages.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { foodPlantsOf } from '@terrain/shared/world/food-plants.ts';
import { fruitAt } from '@terrain/shared/world/fruit-places.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, test } from 'vitest';
import { Living, type PickedFruit } from './living.ts';

const [ME, FRIEND] = [1, 2];
const plants = foodPlantsOf(theValley());
const NUMBER = plants.findIndex(({ kind }) => kind === 'skyplum');
const plant = plants[NUMBER] as (typeof plants)[number];
const ALL = [0, 1, 2];
const hungry = { share: 0.1, digesting: 0, hunger: 0 };
const EAST = Math.PI / 2;

/** A creature this far from the middle of the plant, on the side of this angle, facing it. */
const beside = (angle: number, away = 1): Place => ({
  x: plant.x - Math.sin(angle) * away,
  z: plant.z - Math.cos(angle) * away,
  heading: angle,
});
const awayFrom = (from: Place, fruit: number) => {
  const { x, z } = fruitAt(plant, fruit);
  return Math.hypot(x - from.x, z - from.z);
};
const nearest = (from: Place, of: number[] = ALL) =>
  [...of].sort((a, b) => awayFrom(from, a) - awayFrom(from, b))[0] as number;

function valley(saved: PickedFruit[] = [], start = 0) {
  let now = start;
  const living = new Living(tuning, () => now);
  living.restore(saved);
  const places = new Map<number, Place>();
  const come = (id: number, place: Place) => {
    living.join(id, starter, undefined, hungry);
    places.set(id, place);
  };
  const pass = (seconds: number) => {
    for (let done = 0; done < seconds - 1e-9; done += 0.1) {
      now += 100;
      living.tick(0.1, (id) => ({ place: places.get(id) as Place, confirmed: 0 }));
    }
  };
  const food = (id = ME) => living.seen(id).food as Food;
  const eat = (id = ME) => {
    living.eat(id, 0);
    pass(0.1);
  };
  const helping = (id = ME) => {
    eat(id);
    pass(tuning.eating.seconds);
  };
  const left = (id = ME) =>
    living.seen(id).picked?.find(([number]) => number === NUMBER)?.[1] ?? ALL;
  const away = (minutes: number) => {
    now += minutes * 60_000;
  };
  return { living, places, come, pass, food, eat, helping, left, away, now: () => now };
}

describe('the fruit that goes is the one at the mouth', () => {
  test.each([EAST, -EAST, 0, Math.PI])('from the side of %f', (angle) => {
    const one = valley();
    one.come(ME, beside(angle));
    one.eat();
    const meant = nearest(beside(angle));
    expect(one.food()).toMatchObject({ eating: NUMBER, fruit: meant });
    one.pass(tuning.eating.seconds);
    expect(one.left()).toEqual(ALL.filter((fruit) => fruit !== meant));
  });

  test('and not the same one from every side', () => {
    const meant = [EAST, -EAST, 0, Math.PI].map((angle) => nearest(beside(angle)));
    expect(new Set(meant).size).toBeGreaterThan(1);
  });
});

describe('two at one plant', () => {
  test('never eat the same fruit, even from the same side', () => {
    const one = valley();
    one.come(ME, beside(EAST));
    one.come(FRIEND, beside(EAST));
    one.living.eat(ME, 0);
    one.eat(FRIEND);
    const [mine, theirs] = [one.food(ME).fruit, one.food(FRIEND).fruit];
    expect(theirs).toBeDefined();
    expect(theirs).not.toBe(mine);
    one.pass(tuning.eating.seconds);
    expect(one.left()).toHaveLength(1);
  });

  test('where one fruit is left, only one of them starts on it, until that one breaks off', () => {
    const due = tuning.eating.regrowMinutes * 60_000;
    const one = valley([
      { plant: NUMBER, fruit: 0, due },
      { plant: NUMBER, fruit: 1, due },
    ]);
    one.come(ME, beside(EAST));
    one.come(FRIEND, beside(-EAST));
    one.eat(ME);
    one.eat(FRIEND);
    expect(one.food(ME)).toMatchObject({ eating: NUMBER, fruit: 2 });
    expect(one.food(FRIEND).eating).toBeUndefined();

    one.places.set(ME, beside(EAST, 3));
    // The one who got no fruit grazes there meanwhile.
    one.pass(tuning.browsing.seconds * tuning.browsing.mostBites);
    one.eat(FRIEND);
    expect(one.food(FRIEND)).toMatchObject({ eating: NUMBER, fruit: 2 });
  });
});

describe('what was picked', () => {
  test('is the same for someone who comes later, and for one who walks away and back', () => {
    const one = valley();
    one.come(ME, beside(EAST));
    one.helping();
    const left = one.left();
    one.come(FRIEND, beside(-EAST));
    one.pass(0.1);
    expect(one.left(FRIEND)).toEqual(left);
    one.places.set(ME, beside(EAST, 20));
    one.pass(60);
    one.places.set(ME, beside(EAST));
    expect(one.left()).toEqual(left);
  });

  test('stays picked over a restart, and grows back when it would have', () => {
    const before = valley();
    before.come(ME, beside(EAST));
    before.helping();
    const left = before.left();
    expect(left).toHaveLength(2);

    const after = valley(before.living.pickedFruit(), before.now());
    after.come(ME, beside(EAST));
    after.pass(0.1);
    expect(after.left()).toEqual(left);
    after.away(tuning.eating.regrowMinutes - 0.1);
    expect(after.left()).toEqual(left);
    after.away(0.2);
    expect(after.left()).toEqual(ALL);
    expect(after.living.pickedFruit()).toEqual([]);
  });

  const later = 60_000;
  test.each<[string, PickedFruit]>([
    ['a plant that there is not', { plant: plants.length, fruit: 0, due: later }],
    ['half a plant', { plant: 0.5, fruit: 0, due: later }],
    ['a fruit that there is not', { plant: NUMBER, fruit: tuning.eating.fruit, due: later }],
    ['less than no fruit', { plant: NUMBER, fruit: -1, due: later }],
    ['no time at all', { plant: NUMBER, fruit: 0, due: Number.NaN }],
  ])('leaves out a saved line with %s', (_, line) => {
    expect(valley([line]).living.pickedFruit()).toEqual([]);
  });

  test('never waits longer to grow than a fruit does, whatever was saved', () => {
    const one = valley([{ plant: NUMBER, fruit: 0, due: 1e15 }]);
    one.come(ME, beside(EAST));
    one.away(tuning.eating.regrowMinutes + 0.1);
    expect(one.left()).toEqual(ALL);
  });
});
