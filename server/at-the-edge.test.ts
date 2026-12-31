import { starter } from '@terrain/shared/design/starter.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import map from '@terrain/shared/world/valley.json' with { type: 'json' };
import { expect, test } from 'vitest';
import { Animals } from './animals/animals.ts';
import { kinds } from './animals/kinds.ts';
import { gettingAbout } from './getting-about.ts';
import { World } from './world.ts';

const TICKS = tuning.connection.ticksPerSecond;
const paceOf = gettingAbout(tuning);
const pace = paceOf(starter);
/** The one that is followed is a grazer. Other kinds that live near could stand in its way to the edge. */
const grazers = kinds.filter(({ temper }) => temper === 'grazers');
const edge = map.half - tuning.movement.stopShortOfEdgeMetres;

/** The same uneven numbers from 0 to 1 every time. */
function chances(seed: number) {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

/** Where a player is in each tick who follows one animal wherever it goes. */
function following(seed: number, seconds: number) {
  const animals = new Animals(grazers, { tuning, paceOf, chance: chances(seed * 7919) });
  const world = new World({
    ...tuning.connection,
    pace,
    bodiesAt: (tick) => animals.bodiesAt(tick),
    // The world would put the player back, but the step itself has to be right.
    onLost: () => {
      throw new Error('a step led nowhere');
    },
  });
  const [first] = animals.seen();
  if (!first) throw new Error('no animals here');
  const from = { x: first.x + 3 * Math.sin(seed), z: first.z + 3 * Math.cos(seed), heading: 0 };
  const { you } = world.join(from, pace);
  return Array.from({ length: seconds * TICKS }, (_, i) => {
    const me = world.placeOf(you);
    const [animal] = animals.seen();
    if (!me || !animal) throw new Error('somebody left');
    const push = { x: animal.x - me.x, z: animal.z - me.z };
    const far = Math.hypot(push.x, push.z) || 1;
    const step = { number: i + 1, x: push.x / far, z: push.z / far, run: false };
    world.receive(you, { type: 'steps', steps: [{ ...step, sees: Math.max(1, i - 4) }] });
    world.tick();
    animals.tick(1 / TICKS, world.bodies());
    animals.remember(world.now);
    return world.placeOf(you);
  });
}

test('a player who follows an animal to the edge of the valley and along it is always somewhere', () => {
  let atEdge = 0;
  // Each of these gets there within 120 seconds, also past saplings.
  for (const seed of [23, 34, 40])
    for (const place of following(seed, 120)) {
      const furthest = Math.max(Math.abs(place?.x ?? Number.NaN), Math.abs(place?.z ?? Number.NaN));
      if (!(furthest <= edge)) throw new Error(`nowhere, or outside: ${JSON.stringify(place)}`);
      if (furthest > edge - 0.5) atEdge++;
    }
  expect(atEdge).toBeGreaterThan(15 * TICKS);
});
