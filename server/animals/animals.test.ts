import { isAllowed } from '@terrain/shared/biology/allowance.ts';
import type { Design } from '@terrain/shared/design/format.ts';
import { loadDesign, saveDesign } from '@terrain/shared/design/save.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { type Body, gapBetween } from '@terrain/shared/movement/bodies-apart.ts';
import { sizeOf } from '@terrain/shared/movement/body-size.ts';
import { type Place, walk } from '@terrain/shared/movement/walk.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider } from '@terrain/shared/testing/examples.ts';
import { nearestTrunk } from '@terrain/shared/world/trunks.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, test } from 'vitest';
import { gettingAbout } from '../getting-about.ts';
import { Animals } from './animals.ts';
import { type Kind, kinds as everyKind } from './kinds.ts';

const TICK = 1 / 30;
const MINUTE = 60 / TICK;
const valley = theValley();
/** The grazers alone. */
const kinds = everyKind.filter(({ temper }) => temper === 'grazers');
const [grazer] = kinds as [Kind];
const { home } = grazer;
const paceOf = gettingAbout(tuning);
const pace = paceOf(grazer.design);
const far = { x: -200, z: -200, heading: 0 };

/** The same uneven numbers from 0 to 1 every time. */
function chances(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

function valleyWithAnimals(seed = 1) {
  return new Animals(kinds, {
    tuning,
    paceOf,
    chance: chances(seed),
  });
}

/** Where all of them are after each tick, by animal. */
function watch(animals: Animals, ticks: number, players: (tick: number) => Place[] = () => [far]) {
  const seen = animals.seen().map((): Place[] => []);
  for (let tick = 0; tick < ticks; tick++) {
    animals.tick(TICK, players(tick));
    for (const [i, { x, z, heading }] of animals.seen().entries()) seen[i]?.push({ x, z, heading });
  }
  return seen;
}
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);
const farFrom = (spot: { x: number; z: number }, places: Place[]) =>
  // In parts, since a call can't take a million numbers.
  places.reduce<number[]>(([most = 0], place) => [Math.max(most, apart(place, spot))], []);
const steps = (places: Place[]) =>
  places.slice(1).map((place, i) => apart(place, places[i] as Place));
/** How much further, or less far, it goes in one tick than in the one before, at most. */
const mostChange = (moves: number[]) =>
  Math.max(...moves.slice(1).map((metres, i) => Math.abs(metres - (moves[i] as number))));
const signedTurn = (a: Place, b: Place) =>
  Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading));
const turnOf = (a: Place, b: Place) => Math.abs(signedTurn(a, b));

/** The heading to the nearest water. */
function wayToWater({ x, z }: Place) {
  for (let far = 0.5; far < 60; far += 0.5)
    for (let way = 0; way < 2 * Math.PI; way += Math.PI / 16)
      if (valley.waterAt(x + far * Math.sin(way), z + far * Math.cos(way))) return way;
  throw new Error('There is no water near here');
}

describe('every kind of animal', () => {
  test.each(kinds)('is a creature that a player could have made: $temper', ({ design }) => {
    expect(loadDesign(saveDesign(design)).ok).toBe(true);
    expect(isAllowed(design, tuning)).toBe(true);
  });

  test('is told to devices with its body, and no two animals share a number', () => {
    const animals = valleyWithAnimals();
    const ids = animals.seen().map(({ id }) => id);
    expect(ids).toHaveLength(tuning.grazers.groupSize);
    expect(new Set(ids).size).toBe(ids.length);
    // Players count up from 1, so these can never be taken for one.
    expect(Math.max(...ids)).toBeLessThan(0);
    expect(animals.looks.flatMap((look) => look.ids).sort()).toEqual([...ids].sort());
    expect(animals.looks[0]?.creature).toEqual(grazer.design);
  });
});

describe('left alone for ten minutes, animals', () => {
  // Several valleys, since chance decides what they do.
  const days = [1, 2, 3, 4].map((seed) => watch(valleyWithAnimals(seed), 10 * MINUTE));
  const all = days.flat();
  const walks = (places: Place[]) => steps(places).map((metres) => metres > 0.001);

  test('stay on dry ground in the valley, within their home', () => {
    const places = all.flat();
    expect(places.filter(({ x, z }) => valley.waterAt(x, z))).toEqual([]);
    expect(Math.max(...farFrom(home, places))).toBeLessThan(tuning.grazers.homeMetres + 1);
  });

  test('go round the trees, and never into a trunk or along one that they push at', () => {
    const { roomMetres = 0 } = pace;
    const clear = (places: Place[]) =>
      places.map(({ x, z }) => {
        const trunk = nearestTrunk(x, z, roomMetres);
        return trunk ? apart(trunk, { x, z }) - trunk.keep : Number.POSITIVE_INFINITY;
      });
    const gaps = all.flatMap(clear);
    const share = (metres: number) => gaps.filter((gap) => gap < metres).length / gaps.length;
    expect(share(-0.001)).toBe(0);
    // They do come by them.
    expect(share(1.5)).toBeGreaterThan(0.001);
    expect(share(0.01)).toBeLessThan(0.001);
  });

  test('walk about and stand still by turns, each for a good while', () => {
    for (const places of all) {
      const walking = walks(places);
      const share = walking.filter(Boolean).length / walking.length;
      expect(share).toBeGreaterThan(0.08);
      expect(share).toBeLessThan(0.6);
      const changes = walking.filter((now, i) => i > 0 && now !== walking[i - 1]).length;
      expect(changes / 10).toBeLessThan(16);
      // Over the whole time, it saw more of its home than one spot.
      expect(Math.max(...farFrom(places[0] as Place, places))).toBeGreaterThan(6);
    }
  });

  test('are hardly ever all quite still, and none stands like a statue', () => {
    for (const herd of days) {
      const walking = herd.map(walks);
      const windows = Array.from({ length: 60 }, (_, i) => [i, i + 1].map((n) => (n * 10) / TICK));
      const frozen = windows.filter(([from, to]) =>
        walking.every((moves) => !moves.slice(from, to).includes(true)),
      );
      expect(frozen.length / windows.length).toBeLessThan(0.1);
      for (const moves of walking) {
        const still = moves.reduce<{ now: number; most: number }>(
          ({ now, most }, moved) => ({ now: moved ? 0 : now + 1, most: Math.max(most, now) }),
          { now: 0, most: 0 },
        );
        expect(still.most * TICK).toBeLessThan(75);
      }
    }
  });

  test('never jump, spin on the spot, or start or stop suddenly', () => {
    const walk = pace.walkMetresPerSecond * TICK;
    for (const places of all) {
      const moves = steps(places);
      const turns = places.slice(1).map((place, i) => turnOf(place, places[i] as Place));
      const changes = moves.slice(1).map((metres, i) => Math.abs(metres - (moves[i] as number)));
      const onTheSpot = turns.filter((turn, i) => turn > 0.002 && (moves[i] as number) < 0.001);
      expect(Math.max(...moves)).toBeLessThan(walk * 1.05);
      expect(Math.max(...turns)).toBeLessThan(tuning.animals.turnSpeed * TICK * 1.05);
      expect(Math.max(...changes)).toBeLessThan(walk * 0.1);
      expect(onTheSpot).toEqual([]);
    }
  });

  // It takes rare moments to be held, such as with a trunk ahead and another animal behind. Some of these have them.
  test.each([
    [5, 6],
    [7, 8],
    [9, 10],
    [11, 12],
    [15, 20],
    [23, 40],
  ])(
    'go just as gently in other valleys, where something is in their way (%i and %i)',
    (...seeds) => {
      const walk = pace.walkMetresPerSecond * TICK;
      for (const places of seeds.flatMap((seed) => watch(valleyWithAnimals(seed), 10 * MINUTE))) {
        const moves = steps(places);
        const turns = places.slice(1).map((place, i) => turnOf(place, places[i] as Place));
        expect(Math.max(...moves)).toBeLessThan(walk * 1.05);
        expect(Math.max(...turns)).toBeLessThan(tuning.animals.turnSpeed * TICK * 1.05);
        expect(mostChange(moves)).toBeLessThan(walk * 0.1);
        expect(turns.filter((turn, i) => turn > 0.002 && (moves[i] as number) < 0.001)).toEqual([]);
      }
    },
  );

  test('stay loosely together, without standing in each other', () => {
    for (const herd of days) {
      const gaps = (herd[0] ?? []).map((_, tick) => {
        const places = herd.map((animal) => animal[tick] as Place);
        return places.flatMap((a, i) => places.slice(i + 1).map((b) => apart(a, b)));
      });
      const share = (is: (pairs: number[]) => boolean) => gaps.filter(is).length / gaps.length;
      const wide = tuning.grazers.togetherMetres * 2.5;
      expect(share((pairs) => Math.max(...pairs) > wide)).toBeLessThan(0.1);
      expect(share((pairs) => Math.min(...pairs) < 0.8)).toBeLessThan(0.005);
    }
  });

  test('do not all set off at once', () => {
    for (const herd of days) {
      const [first = [], ...others] = herd.map((places) =>
        walks(places).flatMap((now, i, walking) => (now && !walking[i - 1] ? [i] : [])),
      );
      const together = first.filter((tick) =>
        others.every((ticks) => ticks.some((other) => Math.abs(other - tick) < 1 / TICK)),
      );
      expect(first.length).toBeGreaterThan(5);
      expect(together.length / first.length).toBeLessThan(0.1);
    }
  });
});

test('the same chances give the same day, and others another', () => {
  const day = (seed: number) => watch(valleyWithAnimals(seed), 2 * MINUTE);
  expect(day(5)).toEqual(day(5));
  expect(day(5)).not.toEqual(day(6));
});

describe('a player among them', () => {
  test('is never in the company of an animal that stands in the way', () => {
    for (const seed of [1, 2, 3]) {
      const animals = valleyWithAnimals(seed);
      watch(animals, MINUTE);
      const { x, z } = animals.seen()[0] as Place;
      const player = { x: x + 0.3, z, heading: 0 };
      watch(animals, 4 / TICK, () => [player]);
      for (const animal of animals.seen())
        expect(apart(animal, player)).toBeGreaterThan(tuning.animals.asideMetres * 0.9);
    }
  });

  test('who has gone is not followed', () => {
    const animals = valleyWithAnimals();
    watch(animals, MINUTE);
    const start = animals.seen()[0] as Place;
    // Out of their home, slower than they walk.
    const leaving = (tick: number) => ({ x: start.x, z: start.z - tick * TICK, heading: Math.PI });
    watch(animals, MINUTE, (tick) => [leaving(tick)]);
    for (const animal of animals.seen())
      expect(apart(animal, home)).toBeLessThan(tuning.grazers.homeMetres + 1);
  });

  test('cannot drive them into the water', () => {
    const animals = valleyWithAnimals(2);
    const wet: unknown[] = [];
    for (let tick = 0; tick < 3 * MINUTE; tick++) {
      // Right behind the same one all the time, from the side away from the river.
      const { x, z } = animals.seen()[0] as Place;
      animals.tick(TICK, [{ x: x - 0.8, z, heading: Math.PI / 2 }]);
      wet.push(...animals.seen().filter((animal) => valley.waterAt(animal.x, animal.z)));
    }
    expect(wet).toEqual([]);
  });

  // Two at a time, so that no test takes too long.
  test.each([
    [1, 2],
    [3, 4],
    [5, 6],
    [7, 8],
  ])(
    'who has driven one to the water and left leaves it free to walk away (%i and %i)',
    (...seeds) => {
      const wentAway = seeds.map((seed) => {
        const animals = valleyWithAnimals(seed);
        const one = () => animals.seen()[0] as Place;
        watch(animals, 40 / TICK, () => {
          // Behind it, with the water ahead of it.
          const { x, z } = one();
          const way = wayToWater(one());
          return [{ x: x - Math.sin(way), z: z - Math.cos(way), heading: way }];
        });
        const [places = []] = watch(animals, 3 * MINUTE);
        return Math.max(...farFrom(places[0] as Place, places));
      });
      expect(Math.min(...wentAway)).toBeGreaterThan(2);
    },
  );

  test('who walks right into one does not make it tremble', () => {
    const walker = paceOf(starter);
    const days = [1, 2, 3, 4, 5, 6].map((seed) => {
      const animals = valleyWithAnimals(seed);
      const one = () => animals.seen()[0] as Place;
      let player = { ...one(), x: one().x - 3 };
      const [places = []] = watch(animals, 40 / TICK, () => {
        const push = { x: one().x - player.x, z: one().z - player.z, run: false };
        player = walk(player, push, walker, TICK);
        return [player];
      });
      const turns = places.slice(1).map((place, i) => signedTurn(places[i] as Place, place));
      // One way in this tick and the other way in the next, by more than a third of a degree.
      const isBack = (turn: number, i: number) =>
        turn * (turns[i - 1] ?? 0) < 0 && Math.abs(turn - (turns[i - 1] ?? 0)) > 0.006;
      return turns.filter(isBack).length / turns.length;
    });
    expect(Math.max(...days)).toBeLessThan(0.02);
  });
});

describe('animals are solid', () => {
  const size = sizeOf(starter, tuning.trunks);
  const walker = paceOf(starter);
  /** A valley with this many of them, closer together than usual, so that they are in each other's way. */
  const crowded = (seed: number, groupSize = 10) =>
    new Animals(kinds, {
      tuning: { ...tuning, grazers: { ...tuning.grazers, groupSize, togetherMetres: 3 } },
      paceOf,
      chance: chances(seed),
    });
  const bodies = (animals: Animals): readonly Body[] => {
    animals.remember(0);
    return animals.bodiesAt(undefined);
  };
  /** Lets a tick pass, and says how close the two closest bodies are and who was entered further than before. */
  const tick = (animals: Animals, players: (Place | Body)[]) => {
    animals.tick(TICK, players);
    return bodies(animals);
  };
  const pairs = (all: readonly Body[]) =>
    all.flatMap((one, i) => all.slice(i + 1).map((other) => gapBetween(one, other)));

  test('to each other, also in a crowd', () => {
    for (const seed of [1, 2]) {
      const animals = crowded(seed);
      let least = pairs(bodies(animals)).map(() => 0);
      for (let i = 0; i < 2 * MINUTE; i++) {
        const gaps = pairs(tick(animals, [far]));
        // Some may stand in each other when they come to be. They only ever get out.
        for (const [n, gap] of gaps.entries())
          expect(gap).toBeGreaterThan(Math.min(0, least[n] as number) - 0.005);
        least = i === 0 ? gaps : gaps.map((gap, n) => Math.max(gap, least[n] as number));
      }
    }
  });

  test('and slow down in time for each other, instead of stopping dead', () => {
    const step = pace.walkMetresPerSecond * TICK;
    for (const seed of [3, 4])
      for (const places of watch(crowded(seed), 5 * MINUTE))
        expect(mostChange(steps(places))).toBeLessThan(step * 0.1);
  });

  test('to a player who stands among them: none walks into them or turns its head into them', () => {
    for (const seed of [1, 2, 3, 4]) {
      const animals = crowded(seed);
      watch(animals, MINUTE / 2);
      const { x, z } = animals.seen()[0] as Place;
      // Half a turn on, so that some are in the way and some come by.
      const you: Body = { x: x + 0.9, z: z + 0.5, heading: seed, ...size };
      let least = bodies(animals).map((one) => gapBetween(one, you));
      for (let i = 0; i < MINUTE; i++) {
        const gaps = tick(animals, [you]).map((one) => gapBetween(one, you));
        for (const [n, gap] of gaps.entries())
          expect(gap).toBeGreaterThan(Math.min(0, least[n] as number) - 0.005);
        least = gaps.map((gap, n) => Math.max(gap, least[n] as number));
      }
    }
  });

  test('and one that a player has got into makes room at once, also in a crowd', () => {
    const times: number[] = [];
    for (let seed = 1; seed <= 24; seed++) {
      const animals = crowded(seed);
      watch(animals, MINUTE / 4);
      // As on a slow link, where the animal hears of them late: they are in its side before it knows.
      const { x, z, heading } = animals.seen()[seed % 10] as Place;
      const you: Body = {
        x: x + 0.3 * Math.cos(heading),
        z: z - 0.3 * Math.sin(heading),
        heading,
        ...size,
      };
      const deepest = () => Math.min(...bodies(animals).map((one) => gapBetween(one, you)));
      let ticks = 0;
      for (; ticks < MINUTE && deepest() < -0.1; ticks++) tick(animals, [you]);
      times.push(ticks * TICK);
    }
    // One that is hemmed in may take a little longer.
    expect(times.reduce((sum, time) => sum + time, 0) / times.length).toBeLessThan(0.25);
  });

  // Two at a time, so that no test takes too long.
  test.each([
    [1, 2],
    [3, 4],
    [5, 6],
    [7, 8],
  ])(
    'and yet a player always gets by, also where water, trees and several of them are in the way (%i and %i)',
    (...seeds) => {
      const waits: number[] = [];
      for (const seed of seeds) {
        const animals = crowded(seed);
        watch(animals, MINUTE / 2);
        // To each of them in turn, driving it to the water, and on to the other side of it.
        let you: Place = { ...home, heading: 0 };
        for (let n = 0; n < 6; n++) {
          const one = () => animals.seen()[n] as Place;
          for (let i = 0; i < 8 / TICK; i++) {
            const push = { x: one().x - you.x, z: one().z - you.z, run: false };
            you = walk(you, push, walker, TICK, bodies(animals));
            tick(animals, [{ ...you, ...size }]);
          }
          const way = seed + n * 1.7;
          const goal = { x: home.x + 20 * Math.sin(way), z: home.z + 20 * Math.cos(way) };
          const straight = apart(you, goal) / walker.walkMetresPerSecond;
          let ticks = 0;
          for (; ticks < MINUTE && apart(you, goal) > 0.3; ticks++) {
            const push = { x: goal.x - you.x, z: goal.z - you.z, run: false };
            const long = Math.max(1, Math.hypot(push.x, push.z));
            you = walk(
              you,
              { x: push.x / long, z: push.z / long, run: false },
              walker,
              TICK,
              bodies(animals),
            );
            tick(animals, [{ ...you, ...size }]);
          }
          waits.push(ticks * TICK - straight);
        }
      }
      // Beyond the time of the straight way, with a second for slowing down at its end.
      expect(Math.max(...waits)).toBeLessThan(5);
    },
  );

  test('and one that is held between a player and the water, trees or others gets away in the end', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const animals = crowded(seed, 6);
      const one = () => animals.seen()[0] as Place;
      let you: Place = { ...home, heading: 0 };
      // Someone who keeps pushing it towards the water for half a minute.
      for (let i = 0; i < MINUTE / 2; i++) {
        const way = wayToWater(one());
        const behind = { x: one().x - Math.sin(way), z: one().z - Math.cos(way) };
        const push = { x: behind.x - you.x, z: behind.z - you.z, run: false };
        you = walk(you, push, walker, TICK, bodies(animals));
        tick(animals, [{ ...you, ...size }]);
      }
      const from = one();
      // They stay where they are now, close to it, and it still finds its way out.
      let most = 0;
      for (let i = 0; i < MINUTE && most < tuning.animals.asideMetres; i++) {
        tick(animals, [{ ...you, ...size }]);
        most = Math.max(most, apart(one(), you), apart(one(), from));
      }
      expect(most).toBeGreaterThanOrEqual(tuning.animals.asideMetres);
    }
  });

  test.each<[string, Design]>([
    ['the first creature', starter],
    ['a long one', ribbon],
    ['a tall one', strider],
  ])('one that is followed goes on its way, and not round in circles: by %s', (_, design) => {
    const pace = paceOf(design);
    const { size } = pace;
    const chases = Array.from({ length: 9 }, (_, seed) => {
      const animals = crowded(seed + 1, 4);
      watch(animals, MINUTE / 4);
      const one = () => animals.seen()[0] as Place;
      let you: Place = {
        ...one(),
        x: one().x + 4 * Math.sin(seed),
        z: one().z + 4 * Math.cos(seed),
      };
      const places: Place[] = [];
      for (let i = 0; i < 20 / TICK; i++) {
        const far = apart(you, one()) || 1;
        const push = { x: (one().x - you.x) / far, z: (one().z - you.z) / far, run: false };
        you = walk(you, push, pace, TICK, bodies(animals));
        tick(animals, [{ ...you, ...size }]);
        // The first moments are for getting there.
        if (i > 3 / TICK) places.push(one());
      }
      const turned = places
        .slice(1)
        .reduce((sum, to, i) => sum + signedTurn(places[i] as Place, to), 0);
      const away = Math.max(...farFrom(places[0] as Place, places));
      return { turns: Math.abs(turned) / (2 * Math.PI), away };
    });
    const middle = (of: (chase: (typeof chases)[0]) => number) =>
      chases.map(of).sort((a, b) => a - b)[4] as number;
    // Without anything against it, it is nearly five turns in these 17 seconds.
    expect(middle(({ turns }) => turns)).toBeLessThan(1);
    expect(middle(({ away }) => away)).toBeGreaterThan(12);
  });
});
