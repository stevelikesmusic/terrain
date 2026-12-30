import { starter } from '@terrain/shared/design/starter.ts';
import type { Place, Push } from '@terrain/shared/movement/walk.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { expect, test } from 'vitest';
import { gettingAbout } from '../../server/getting-about.ts';
import { World } from '../../server/world.ts';
import { Walker } from './walker.ts';

const FRAME = 1 / 60;
const TICK = 1 / tuning.connection.ticksPerSecond;
const apart = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.z - b.z);

test('across the river over a slow link that loses messages, the device foresees what the server says', () => {
  const pace = gettingAbout(tuning)(starter);
  const world = new World({ ...tuning.connection, pace });
  const start = { x: 14, z: 0, heading: 0 };
  const { you } = world.join(start);
  const onServer = () => world.placeOf(you) as Place;
  const walker = new Walker({ start: onServer(), pace, tickSeconds: TICK });
  const underWay: { due: number; arrive: () => void }[] = [];
  let [now, sent, sinceTick] = [0, 0, 0];
  /** 200 ms each way, and every fifth message lost. */
  const post = (arrive: () => void) => {
    if (sent++ % 5 !== 0) underWay.push({ due: now + 0.2, arrive });
  };
  const seen: Place[] = [];
  const play = (seconds: number, push: Push) => {
    for (const end = now + seconds; now < end; ) {
      now += FRAME;
      while (underWay[0] && underWay[0].due <= now) underWay.shift()?.arrive();
      const steps = walker.pass(FRAME, push);
      if (steps) post(() => world.receive(you, steps));
      sinceTick += FRAME;
      if (sinceTick >= TICK - 1e-9) {
        sinceTick -= TICK;
        world.tick();
        const { players, confirmed } = world.seenBy(you);
        const me = players.find(({ id }) => id === you);
        post(() => me && walker.correct(me, confirmed));
      }
      seen.push(walker.shown());
    }
  };

  const depths = () => seen.map(({ x, z }) => theValley().waterAt(x, z)?.depth ?? 0);
  play(24, { x: 1, z: 0, run: true });
  expect(Math.max(...depths())).toBeGreaterThan(1.5);
  // Nobody is pulled back on the way.
  for (const [i, place] of seen.slice(1).entries())
    expect(place.x).toBeGreaterThanOrEqual((seen[i] as Place).x - 0.001);
  play(2, { x: 0, z: 0, run: false });
  expect(onServer().x).toBeGreaterThan(65);
  expect(apart(walker.shown(), onServer())).toBeLessThan(0.01);
});
