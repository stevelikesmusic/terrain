import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { trundler } from '@terrain/shared/testing/examples.ts';
import { Vector3 } from 'three/webgpu';
import { expect, test } from 'vitest';
import { World } from '../../server/world.ts';
import tuning from '../../shared/tuning/tuning.json' with { type: 'json' };
import { quickStanding } from '../creature/standing.ts';
import { Stroll } from '../creature/strolling.ts';
import { Company } from './company.ts';

const FRAME = 1 / 60;
const level = () => ({ height: 0 });
/** A sole this near to the ground is on it, in metres. */
const DOWN = 0.002;

/** The same uneven numbers from 0 to 1 every time. */
function chance(state: number) {
  let now = state;
  return () => {
    now = (now * 1103515245 + 12345) % 2147483648;
    return now / 2147483648;
  };
}

/** Messages arrive after this many seconds, or up to so many more, and never overtake each other. */
function wire(delay: number, uneven: number, random: () => number) {
  const underWay: { due: number; arrive: () => void }[] = [];
  let last = 0;
  return {
    post(now: number, arrive: () => void) {
      last = Math.max(last, now + delay + random() * uneven);
      underWay.push({ due: last, arrive });
    },
    deliver(now: number) {
      while (underWay[0] && underWay[0].due <= now) underWay.shift()?.arrive();
    },
  };
}

const solesOf = ({ volumes, turn, at }: Stroll) =>
  volumes
    .filter(({ of }) => of === 'foot')
    .map(({ from: { x, y, z }, fromRadius, tall }) =>
      new Vector3(x, y - fromRadius * tall, z).applyQuaternion(turn).add(at),
    );

/** A friend runs for two seconds and stops. Gives where a watcher sees their middle and their feet in every frame. */
function runsAndStops(design: Design, delay: number, uneven: number) {
  const { connection } = tuning;
  const world = new World({
    ticksPerSecond: connection.ticksPerSecond.value,
    mostTicksToCatchUp: connection.mostTicksToCatchUp.value,
    stepsKeptWaiting: connection.stepsKeptWaiting.value,
    waitsLessAfterSeconds: connection.waitsLessAfterSeconds.value,
    pace: { walkMetresPerSecond: 3, runMetresPerSecond: 8 },
  });
  const random = chance(11);
  let now = 100;
  const devices = [0, 1].map(() => {
    const company = new Company();
    const [up, down] = [wire(delay, uneven, random), wire(delay, uneven, random)];
    const welcome = { ...world.join(), turn: 1, creature: design };
    const { friendsBehindSeconds } = connection;
    const sky = { dayLightSeconds: 100, nightSeconds: 50 };
    down.post(now, () =>
      company.hear({ ...welcome, friendsBehindSeconds: friendsBehindSeconds.value, sky }, now),
    );
    return { you: welcome.you, company, up, down };
  });
  const [runner, watcher] = devices as [(typeof devices)[0], (typeof devices)[0]];
  const body = new Stroll(quickStanding(design));
  const seen: { seconds: number; z: number; feet: Vector3[] }[] = [];
  let ticked = 100;
  while (now < 106) {
    now += FRAME;
    for (const { up, down } of devices) {
      up.deliver(now);
      down.deliver(now);
    }
    for (; now - ticked >= 1 / connection.ticksPerSecond.value; ) {
      ticked += 1 / connection.ticksPerSecond.value;
      world.tick();
      for (const { you, company, down } of devices) {
        const message = world.seenBy(you);
        down.post(now, () => company.hear(message, now));
      }
    }
    for (const { you, company, up } of devices) {
      const runs = you === runner.you && now > 101 && now < 103;
      const steps = company.pass(FRAME, { x: 0, z: runs ? 1 : 0, run: runs });
      if (steps) up.post(now, () => world.receive(you, steps));
    }
    const place = watcher.company.others(now).get(runner.you);
    if (!place) continue;
    body.go(FRAME, place, level);
    seen.push({ seconds: now, z: place.z, feet: solesOf(body) });
  }
  return seen;
}

test.each([
  ['the first creature on an even network', starter, 0.03, 0.005],
  ['the first creature on an uneven one', starter, 0.05, 0.08],
  ['one on six legs on a slow, uneven one', trundler, 0.15, 0.08],
])('a friend who stops stands still, without feet that slide: %s', (_, design, delay, uneven) => {
  const seen = runsAndStops(design, delay, uneven);
  const settled = seen.filter(({ seconds }) => seconds > 104.5);
  const places = settled.map(({ z }) => z);
  expect(Math.max(...places) - Math.min(...places)).toBeLessThan(0.001);
  expect(places[0]).toBeGreaterThan(10);
  const slid = seen.slice(1).flatMap(({ feet }, i) =>
    feet.flatMap((foot, n) => {
      const before = seen[i]?.feet[n] as Vector3;
      return foot.y < DOWN && before.y < DOWN ? [foot.distanceTo(before)] : [];
    }),
  );
  expect(slid.length).toBeGreaterThan(100);
  expect(Math.max(...slid)).toBeLessThan(0.01);
});
