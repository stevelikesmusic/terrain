import { isAllowed } from '@terrain/shared/biology/allowance.ts';
import { paceOf } from '@terrain/shared/biology/pace.ts';
import { loadDesign, saveDesign } from '@terrain/shared/design/save.ts';
import { inside, type Place } from '@terrain/shared/movement/walk.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, test } from 'vitest';
import { Animals } from './animals.ts';
import { kinds } from './kinds.ts';

const TICK = 1 / 30;
const MINUTE = 60 / TICK;
const valley = theValley();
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
    paceOf: (design) => paceOf(design, tuning),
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
const steps = (places: Place[]) =>
  places.slice(1).map((place, i) => apart(place, places[i] as Place));
const turnOf = (a: Place, b: Place) =>
  Math.abs(Math.atan2(Math.sin(a.heading - b.heading), Math.cos(a.heading - b.heading)));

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
    expect(animals.looks[0]?.creature).toEqual(kinds[0]?.design);
  });
});

describe('left alone for ten minutes, animals', () => {
  // Several valleys, since chance decides what they do.
  const days = [1, 2, 3, 4].map((seed) => watch(valleyWithAnimals(seed), 10 * MINUTE));

  test('stay on dry ground in the valley, within their home', () => {
    const [{ home }] = kinds as [(typeof kinds)[0]];
    for (const place of days.flat(2)) {
      expect(valley.waterAt(place.x, place.z)).toBeUndefined();
      expect(inside(place, paceOf(kinds[0]!.design, tuning))).toEqual(place);
      expect(apart(place, home)).toBeLessThan(tuning.grazers.homeMetres + 1);
    }
  });

  test('walk about and stand still by turns, each for a good while', () => {
    for (const places of days.flat()) {
      const walking = steps(places).map((metres) => metres > 0.001);
      const share = walking.filter(Boolean).length / walking.length;
      expect(share).toBeGreaterThan(0.08);
      expect(share).toBeLessThan(0.6);
      const changes = walking.filter((walks, i) => i > 0 && walks !== walking[i - 1]).length;
      expect(changes / 10).toBeLessThan(16);
      // Over the whole time, it saw more of its home than one spot.
      expect(Math.max(...places.map((place) => apart(place, places[0] as Place)))).toBeGreaterThan(6);
    }
  });

  test('never jump, spin on the spot or start at full speed', () => {
    const walk = paceOf(kinds[0]!.design, tuning).walkMetresPerSecond * TICK;
    for (const places of days.flat()) {
      const moves = steps(places);
      expect(Math.max(...moves)).toBeLessThan(walk * 1.01);
      moves.forEach((metres, i) => {
        const turned = turnOf(places[i + 1] as Place, places[i] as Place);
        expect(turned).toBeLessThan(tuning.animals.turnSpeed * TICK * 1.01);
        if (metres < 1e-6) expect(turned).toBeLessThan(1e-6);
        if (i > 0) expect(Math.abs(metres - (moves[i - 1] ?? 0))).toBeLessThan(walk * 0.1);
      });
    }
  });

  test('stay loosely together, without standing in each other', () => {
    for (const herd of days) {
      const ticks = (herd[0] ?? []).map((_, tick) => herd.map((places) => places[tick] as Place));
      const gaps = ticks.map((places) =>
        places.flatMap((a, i) => places.slice(i + 1).map((b) => apart(a, b))),
      );
      const wide = gaps.filter((pairs) => Math.max(...pairs) > tuning.grazers.togetherMetres * 2.5);
      expect(wide.length / gaps.length).toBeLessThan(0.1);
      const close = gaps.filter((pairs) => Math.min(...pairs) < 0.8);
      expect(close.length / gaps.length).toBeLessThan(0.005);
    }
  });

  test('do not all set off or stop at once', () => {
    for (const herd of days) {
      const walks = herd.map((places) => steps(places).map((metres) => metres > 0.001));
      const starts = walks.map((walking) =>
        walking.flatMap((now, i) => (now && !walking[i - 1] ? [i] : [])),
      );
      const [first = [], ...others] = starts;
      const together = first.filter((tick) =>
        others.every((ticks) => ticks.some((other) => Math.abs(other - tick) < 1 / TICK)),
      );
      expect(together.length).toBeLessThan(first.length * 0.1);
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
    const { home } = kinds[0] as (typeof kinds)[0];
    for (const animal of animals.seen())
      expect(apart(animal, home)).toBeLessThan(tuning.grazers.homeMetres + 1);
  });

  test('cannot drive them into the water or out of the valley', () => {
    const animals = valleyWithAnimals(2);
    let near: Place = far;
    for (let tick = 0; tick < 3 * MINUTE; tick++) {
      // Right behind the same one all the time, from the side away from the river.
      const { x, z } = animals.seen()[0] as Place;
      near = { x: x - 0.8, z, heading: Math.PI / 2 };
      animals.tick(TICK, [near]);
      for (const animal of animals.seen()) expect(valley.waterAt(animal.x, animal.z)).toBeUndefined();
    }
  });
});
