import { starter } from '@terrain/shared/design/starter.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import type { Step } from '@terrain/shared/protocol/messages.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { expect, test } from 'vitest';
import { gettingAbout } from './getting-about.ts';
import { World } from './world.ts';

const pace = gettingAbout(tuning)(starter);
const TICKS = tuning.connection.ticksPerSecond;
const DEEP = { x: 45, z: 150 };

/** Players of the first creature in one world, each pushed one way for some seconds. */
function swimmers(...places: Place[]) {
  const world = new World({ ...tuning.connection, pace });
  const ids = places.map((place) => world.join(place).you);
  let number = 0;
  return {
    swim(seconds: number, pushes: readonly Pick<Step, 'x' | 'z' | 'run'>[]) {
      for (let i = 0; i < seconds * TICKS; i++) {
        number++;
        ids.forEach((id, n) => {
          const push = pushes[n];
          if (push) world.receive(id, { type: 'steps', steps: [{ number, ...push }] });
        });
        world.tick();
      }
    },
    place: (n: number) => world.placeOf(ids[n] as number) as Place,
  };
}

test('a player who joins in deep water swims at the pace of their creature, however hard they push', () => {
  const { swim, place } = swimmers({ ...DEEP, heading: 0 });
  swim(4, [{ x: 0, z: 1, run: true }]);
  const swum = place(0).z - DEEP.z;
  // A few steps can still be waiting.
  expect(swum).toBeLessThanOrEqual(4 * tuning.swimming.metresPerSecond + 1e-6);
  expect(swum).toBeGreaterThan(3.5 * tuning.swimming.metresPerSecond);
});

test('two players who meet in the water pass each other, as on land', () => {
  const { swim, place } = swimmers(
    { ...DEEP, z: DEEP.z - 4, heading: 0 },
    { ...DEEP, z: DEEP.z + 4, heading: Math.PI },
  );
  swim(6, [
    { x: 0, z: 1, run: true },
    { x: 0, z: -1, run: true },
  ]);
  expect(place(0).z).toBeGreaterThan(DEEP.z + 4);
  expect(place(1).z).toBeLessThan(DEEP.z - 4);
});
