import { starter } from '@terrain/shared/design/starter.ts';
import type { Body } from '@terrain/shared/movement/bodies-apart.ts';
import { sizeOf } from '@terrain/shared/movement/body-size.ts';
import { type Place, walk } from '@terrain/shared/movement/walk.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { trunksNear } from '@terrain/shared/world/trunks.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, test } from 'vitest';
import { gettingAbout } from '../getting-about.ts';
import { Animals } from './animals.ts';
import { type Kind, kinds } from './kinds.ts';

const TICK = 1 / 30;
const paceOf = gettingAbout(tuning);
const START: Place = { x: 0, z: 0, heading: 0 };
const EYES = 2;
const { groundAt } = theValley();

/** The same uneven numbers from 0 to 1 every time. */
function chances(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}
function live(seed: number, only = kinds) {
  const animals = new Animals(only, { tuning, paceOf, chance: chances(seed) });
  let now = 0;
  const tick = () => {
    animals.tick(TICK, []);
    animals.remember(++now);
  };
  tick();
  return { animals, tick, bodies: () => animals.bodiesAt(undefined) };
}
const far = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);
const nearest = <T extends { x: number; z: number }>(from: Place, all: readonly T[]) =>
  all.reduce((a, b) => (far(from, b) < far(from, a) ? b : a));

/** Whether no trunk and no hill is between a player here and the middle of this animal. */
function isInSight(from: Place, animal: Body) {
  const metres = far(from, animal);
  const [low, high] = [
    groundAt(from.x, from.z).height + EYES,
    groundAt(animal.x, animal.z).height + 0.4,
  ];
  return Array.from({ length: Math.floor(metres) }, (_, i) => i / metres).every((share) => {
    const [x, z] = [from.x + (animal.x - from.x) * share, from.z + (animal.z - from.z) * share];
    return trunksNear(x, z, 0).length === 0 && groundAt(x, z).height < low + (high - low) * share;
  });
}

const named = kinds.map((kind): [string, Kind] => [kind.temper, kind]);

describe.each(named)('the %s', (_, kind) => {
  const { ahead, behind, room } = sizeOf(kind.design, tuning.trunks);
  const long = ahead + behind + 2 * room;

  test('can be seen from where a new player starts, and are more than specks', () => {
    const looks = [1, 2, 3].flatMap((seed) => {
      const { tick: pass, bodies } = live(seed, [kind]);
      return Array.from({ length: 300 * 30 }, (_, tick) => {
        pass();
        if (tick % 300) return [];
        const seen = bodies().filter((one) => isInSight(START, one));
        return seen.length > 0 ? [long / far(START, nearest(START, seen))] : [0];
      }).flat();
    });
    const isClear = looks.filter((share) => share > 1 / 50);
    expect(isClear.length / looks.length).toBeGreaterThan(0.8);
  });

  test('are met soon by a new player who walks to them', () => {
    const pace = paceOf(starter);
    for (const seed of [1, 2, 3]) {
      const { animals, tick, bodies } = live(seed);
      const ids = animals.looks.find(({ creature }) => creature === kind.design)?.ids ?? [];
      let you = START;
      let seconds = 0;
      const group = () => animals.seen().filter(({ id }) => ids.includes(id));
      const away = () => far(you, nearest(you, group()));
      for (; seconds < 120 && away() > 10; seconds += TICK) {
        const to = nearest(you, group());
        const push = { x: (to.x - you.x) / away(), z: (to.z - you.z) / away(), run: false };
        you = walk(you, push, pace, TICK, bodies());
        tick();
      }
      expect(seconds).toBeLessThan(45);
    }
  });
});

test('whoever stands among the grazers in the meadow sees the plodders not far off', () => {
  const [grazers, plodders] = ['grazers', 'plodders'].map((name) =>
    kinds.find(({ temper }) => temper === name),
  ) as [Kind, Kind];
  const you = { ...grazers.home, heading: 0 };
  const { homeMetres } = tuning.plodders;
  expect(far(you, plodders.home)).toBeLessThan(40);
  // Each kind still has ground of its own.
  expect(far(grazers.home, plodders.home)).toBeGreaterThan(tuning.grazers.homeMetres + homeMetres);
  expect(
    live(1, [plodders])
      .bodies()
      .some((one) => isInSight(you, one)),
  ).toBe(true);
});
