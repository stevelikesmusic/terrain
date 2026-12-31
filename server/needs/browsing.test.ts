import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import { change, tuning } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider } from '@terrain/shared/testing/examples.ts';
import { foodPlantsOf } from '@terrain/shared/world/food-plants.ts';
import { fruitAt } from '@terrain/shared/world/fruit-places.ts';
import { plantsOf } from '@terrain/shared/world/plants.ts';
import { saplingsOf } from '@terrain/shared/world/saplings.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, test } from 'vitest';
import { Living, type SavedFood } from './living.ts';

const valley = theValley();
const hungry: SavedFood = { share: 0.4, digesting: 0, hunger: 0 };
const fed: SavedFood = { share: 0.75, digesting: 0, hunger: 0 };

/** On the open ground where players start: grass, and no other plant. */
const MEADOW: Place = { x: 3.5, z: 3.5, heading: 0 };

const onStilts = change(strider, ({ parts }) => {
  for (const part of parts) if (part.type === 'leg') part.length = 1500;
});

/** Just south of this spot, looking north at it. */
const before = ({ x, z }: { x: number; z: number }, metres: number): Place => ({
  x,
  z: z - metres,
  heading: 0,
});

/** A tree whose leaves hang low enough for a creature on stilts, and too high for the first creature. */
const tree = plantsOf(valley, 'tree').find(({ shape, size }) => shape === 1 && size < 0.95)!;
const sapling = saplingsOf(valley).find(({ size }) => size < 0.28)!;
const tallSapling = saplingsOf(valley).find(({ size, shape }) => shape === 0 && size > 0.4)!;
const fern = plantsOf(valley, 'fern')[40]!;

function world(now = () => 0) {
  const living = new Living(tuning, now);
  const places = new Map<number, { place: Place; confirmed: number }>();
  const join = (id: number, design: Design, place: Place, food = hungry) => {
    living.join(id, design, undefined, food);
    places.set(id, { place, confirmed: 0 });
  };
  const pass = (seconds: number) => {
    for (let done = 0; done < seconds - 1e-9; done += 0.1) living.tick(0.1, (id) => places.get(id));
  };
  const eat = (id: number) => living.eat(id, 0);
  const left = (id: number) => living.seen(id).food!.left;
  const browsing = (id: number) => living.seen(id).food!.browsing?.of;
  /** Asks to eat, and returns what it begins on. */
  const begins = (id: number) => {
    eat(id);
    pass(0.1);
    return browsing(id);
  };
  const move = (id: number, place: Place) => places.set(id, { place, confirmed: 0 });
  return { living, join, pass, eat, left, browsing, begins, move };
}

describe('grass', () => {
  test('feeds a hungry creature that has no fruit, a little for each bite', () => {
    const one = world();
    one.join(1, starter, MEADOW);
    expect(one.begins(1)).toBe('grass');
    one.pass(tuning.browsing.seconds);
    expect(one.left(1) - hungry.share).toBeGreaterThan(0.02);
    expect(one.left(1) - hungry.share).toBeLessThan(0.15);
  });

  test('goes on for a few bites from one press, and then stops', () => {
    const one = world();
    one.join(1, starter, MEADOW);
    one.begins(1);
    one.pass(tuning.browsing.seconds * 20);
    expect(one.browsing(1)).toBeUndefined();
    const bite = tuning.foodWorth.grass;
    expect(one.left(1) - hungry.share).toBeGreaterThan(bite * 2);
    expect(one.left(1) - hungry.share).toBeLessThan(bite * (tuning.browsing.mostBites + 0.5));
  });

  test('stops when the creature walks off', () => {
    const one = world();
    one.join(1, starter, MEADOW);
    one.begins(1);
    one.move(1, { ...MEADOW, x: MEADOW.x + 2 });
    one.pass(tuning.browsing.seconds * 3);
    expect(one.browsing(1)).toBeUndefined();
    expect(one.left(1)).toBeLessThanOrEqual(hungry.share);
  });

  test('is not eaten by a creature that has plenty', () => {
    const one = world();
    one.join(1, starter, MEADOW, fed);
    expect(one.begins(1)).toBeUndefined();
    expect(one.living.seen(1).food!.peckish).toBe(false);
  });

  test('is eaten by a creature without legs', () => {
    const one = world();
    one.join(1, ribbon, MEADOW);
    expect(one.begins(1)).toBe('grass');
  });

  test('feeds two that graze side by side', () => {
    const one = world();
    one.join(1, starter, MEADOW);
    one.join(2, starter, { ...MEADOW, x: MEADOW.x + 0.3 });
    one.begins(1);
    one.begins(2);
    one.pass(tuning.browsing.seconds);
    expect(one.left(1)).toBeGreaterThan(hungry.share);
    expect(one.left(2)).toBeGreaterThan(hungry.share);
  });

  test('runs out in one spot, is seen by those near, and grows back', () => {
    let clock = 0;
    const one = world(() => clock);
    one.join(1, starter, MEADOW);
    for (let meal = 0; meal < 20; meal++) {
      one.living.join(1, starter);
      one.eat(1);
      one.pass(tuning.browsing.seconds * 6);
    }
    const eaten = one.living.seen(1).browsed!;
    expect(eaten.some(([of, , bites]) => of === 'grass' && bites === 0)).toBe(true);
    clock += tuning.browsing.regrowMinutes * 60_000;
    one.pass(0.1);
    expect(one.living.seen(1).browsed).toBeUndefined();
  });

  test('that is eaten far off is not told of', () => {
    const one = world();
    one.join(1, starter, MEADOW);
    one.join(2, starter, { x: -100, z: -100, heading: 0 });
    one.begins(1);
    one.pass(tuning.browsing.seconds);
    expect(one.living.seen(2).browsed).toBeUndefined();
  });

  test('stays eaten over a restart', () => {
    const one = world();
    one.join(1, starter, MEADOW);
    one.begins(1);
    one.pass(tuning.browsing.seconds);
    const saved = one.living.browsed();
    expect(saved.length).toBeGreaterThan(0);

    const again = world();
    again.living.restoreBrowsed([...saved, { source: 'moss', at: 1, part: 0, due: 1 }]);
    again.join(1, starter, MEADOW);
    again.pass(0.1);
    expect(again.living.seen(1).browsed).toEqual(one.living.seen(1).browsed);
    expect(again.living.browsed()).toEqual(saved);
  });
});

describe('leaves', () => {
  test('of a tree are for a tall creature, and not for a small one', () => {
    const under = before(tree, 1.3);
    const tall = world();
    tall.join(1, onStilts, under);
    expect(tall.begins(1)).toBe('tree');
    const small = world();
    small.join(1, starter, under);
    expect(small.begins(1)).not.toBe('tree');
  });

  test('of a low sapling are for a small creature too, and of a tall one are not', () => {
    const low = world();
    low.join(1, starter, before(sapling, 0.9));
    expect(low.begins(1)).toBe('sapling');
    const high = world();
    high.join(1, starter, before(tallSapling, 0.9));
    expect(high.begins(1)).not.toBe('sapling');
  });

  test('of a fern are eaten from in front of it, rather than the grass', () => {
    const one = world();
    one.join(1, starter, before(fern, 0.9));
    expect(one.begins(1)).toBe('fern');
  });
});

test('a fruit in reach goes before the grass', () => {
  const plant = foodPlantsOf(valley)[0]!;
  const fruit = fruitAt(plant, 0);
  const one = world();
  one.join(1, starter, before(plant, Math.hypot(plant.x - fruit.x, plant.z - fruit.z) + 0.3));
  one.eat(1);
  one.pass(0.1);
  expect(one.living.seen(1).food!.eating).toBe(0);
  expect(one.browsing(1)).toBeUndefined();
});
