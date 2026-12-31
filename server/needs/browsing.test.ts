import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import { change, tuning } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider } from '@terrain/shared/testing/examples.ts';
import { boughs } from '@terrain/shared/world/boughs.ts';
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

function one<T>(of: readonly T[], isIt: (each: T) => boolean): T {
  const found = of.find(isIt);
  if (!found) throw new Error('The valley has no such plant');
  return found;
}

/** A low branch: its leaves hang low enough for a creature on stilts, and too high for the first creature. */
const branch = one(boughs(), ({ low }) => low < 1.5);
const sapling = one(saplingsOf(valley), ({ size }) => size < 0.28);
const tallSapling = one(saplingsOf(valley), ({ size, shape }) => shape === 0 && size > 0.4);
const fern = one(plantsOf(valley, 'fern').slice(40), () => true);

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
  const left = (id: number) => living.seen(id).food?.left ?? Number.NaN;
  const browsing = (id: number) => living.seen(id).food?.browsing?.of;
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
    const game = world();
    game.join(1, starter, MEADOW);
    expect(game.begins(1)).toBe('grass');
    game.pass(tuning.browsing.seconds);
    expect(game.left(1) - hungry.share).toBeGreaterThan(0.02);
    expect(game.left(1) - hungry.share).toBeLessThan(0.15);
  });

  test('goes on for a few bites from one press, and then stops', () => {
    const game = world();
    game.join(1, starter, MEADOW);
    game.begins(1);
    game.pass(tuning.browsing.seconds);
    const bite = game.left(1) - hungry.share;
    game.pass(tuning.browsing.seconds * 20);
    expect(game.browsing(1)).toBeUndefined();
    expect(game.left(1) - hungry.share).toBeGreaterThan(bite * 2);
    expect(game.left(1) - hungry.share).toBeLessThan(bite * (tuning.browsing.mostBites + 0.5));
  });

  test('stops when the creature walks off', () => {
    const game = world();
    game.join(1, starter, MEADOW);
    game.begins(1);
    game.move(1, { ...MEADOW, x: MEADOW.x + 2 });
    game.pass(tuning.browsing.seconds * 3);
    expect(game.browsing(1)).toBeUndefined();
    expect(game.left(1)).toBeLessThanOrEqual(hungry.share);
  });

  test('is not eaten by a creature that has plenty', () => {
    const game = world();
    game.join(1, starter, MEADOW, fed);
    expect(game.begins(1)).toBeUndefined();
    expect(game.living.seen(1).food?.peckish).toBeUndefined();
  });

  test('is not offered to a body that gets nothing from plants', () => {
    const hunter = change(starter, ({ organs }) => {
      organs.diet = 'carnivore';
    });
    const one = world();
    one.join(1, hunter, MEADOW);
    expect(one.begins(1)).toBeUndefined();
    expect(one.living.seen(1).food?.peckish).toBeUndefined();
  });

  test('is eaten by a creature without legs', () => {
    const game = world();
    // The long legless one lives on fish as it is.
    const grazer = change(ribbon, ({ organs }) => {
      organs.diet = 'herbivore';
    });
    game.join(1, grazer, MEADOW);
    expect(game.begins(1)).toBe('grass');
  });

  test('feeds two that graze side by side', () => {
    const game = world();
    game.join(1, starter, MEADOW);
    game.join(2, starter, { ...MEADOW, x: MEADOW.x + 0.3 });
    game.begins(1);
    game.begins(2);
    game.pass(tuning.browsing.seconds);
    expect(game.left(1)).toBeGreaterThan(hungry.share);
    expect(game.left(2)).toBeGreaterThan(hungry.share);
  });

  test('runs out in one spot, is seen by those near, and grows back', () => {
    let clock = 0;
    const game = world(() => clock);
    game.join(1, starter, MEADOW);
    game.begins(1);
    game.pass(tuning.browsing.seconds * 6);
    const eaten = game.living.seen(1).browsed ?? [];
    expect(eaten.some(([of, , bites]) => of === 'grass' && bites === 0)).toBe(true);
    clock += tuning.browsing.regrowMinutes * 60_000;
    game.pass(0.1);
    expect(game.living.seen(1).browsed).toBeUndefined();
  });

  test('that is eaten far off is not told of', () => {
    const game = world();
    game.join(1, starter, MEADOW);
    game.join(2, starter, { x: -100, z: -100, heading: 0 });
    game.begins(1);
    game.pass(tuning.browsing.seconds);
    expect(game.living.seen(2).browsed).toBeUndefined();
  });

  test('stays eaten over a restart', () => {
    const game = world();
    game.join(1, starter, MEADOW);
    game.begins(1);
    game.pass(tuning.browsing.seconds);
    const saved = game.living.browsed();
    expect(saved.length).toBeGreaterThan(0);

    const again = world();
    again.living.restoreBrowsed([...saved, { source: 'moss', at: 1, part: 0, due: 1 }]);
    again.join(1, starter, MEADOW);
    again.pass(0.1);
    expect(again.living.seen(1).browsed).toEqual(game.living.seen(1).browsed);
    expect(again.living.browsed()).toEqual(saved);
  });
});

describe('leaves', () => {
  test('of a tree are for a tall creature, and not for a small one', () => {
    // Where the tall one, walking up to the branch, first has its mouth at the leaves.
    const offered = (metres: number) => {
      const game = world();
      game.join(1, onStilts, before(branch, metres));
      return game.begins(1) === 'tree';
    };
    const metres = Array.from({ length: 80 }, (_, i) => 8 - i / 10).find(offered);
    expect(metres).toBeDefined();
    const small = world();
    small.join(1, starter, before(branch, metres as number));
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
    const game = world();
    game.join(1, starter, before(fern, 0.9));
    expect(game.begins(1)).toBe('fern');
  });
});

test('a fruit in reach goes before the grass', () => {
  const plant = one(foodPlantsOf(valley), () => true);
  const fruit = fruitAt(plant, 0);
  const game = world();
  game.join(1, starter, before(plant, Math.hypot(plant.x - fruit.x, plant.z - fruit.z) + 0.3));
  game.eat(1);
  game.pass(0.1);
  expect(game.living.seen(1).food?.eating).toBe(0);
  expect(game.browsing(1)).toBeUndefined();
});
