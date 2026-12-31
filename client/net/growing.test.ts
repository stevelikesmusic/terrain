import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { type Body, gapBetween } from '@terrain/shared/movement/bodies-apart.ts';
import type { Place, Push } from '@terrain/shared/movement/walk.ts';
import { change, tuning } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider } from '@terrain/shared/testing/examples.ts';
import { trunksNear } from '@terrain/shared/world/trunks.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, test } from 'vitest';
import { Animals } from '../../server/animals/animals.ts';
import { kinds } from '../../server/animals/kinds.ts';
import { gettingAbout } from '../../server/getting-about.ts';
import { GrowingUp } from '../../server/growing-up.ts';
import { World } from '../../server/world.ts';
import { Company } from './company.ts';

const FRAME = 1 / 60;
const TICK = 1 / tuning.connection.ticksPerSecond;
const STILL = { x: 0, z: 0, run: false };
const paceOf = gettingAbout(tuning);
/** A whole childhood in half a minute, so that whatever growing does is over soon, and is twenty times as strong. */
const quick = { ...tuning, age: { ...tuning.age, babyMinutes: 0.2, youngMinutes: 0.3 } };
const CHILDHOOD = 30;
const far = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.z - b.z);

const wide = change(starter, (design) => {
  for (const segment of design.spine) segment.width = 600;
});

interface Life {
  design?: Design;
  start: Place;
  /** One way, in seconds. */
  delay?: number;
  hasAnimals?: boolean;
}

/** A newly hatched creature on a real device and a real server, with a link between them. */
function hatchling({ design = starter, start, delay = 0.05, hasAnimals = false }: Life) {
  const pace = paceOf(design);
  const animals = hasAnimals
    ? new Animals(kinds, { tuning, paceOf, chance: () => 0.5 })
    : undefined;
  const world = new World({
    ...tuning.connection,
    pace,
    ...(animals && { bodiesAt: (tick) => animals.bodiesAt(tick) }),
  });
  const growing = new GrowingUp(quick);
  const company = new Company();
  growing.join(1);
  const joined = world.join(start, pace, growing.sizeOf(1));
  const { you } = joined;
  const underWay: { due: number; arrive: () => void }[] = [];
  let now = 100;
  let sinceTick = 0;
  const post = (arrive: () => void) => underWay.push({ due: now + delay, arrive });
  const { friendsBehindSeconds } = tuning.connection;
  const about = { turn: 1, friendsBehindSeconds, sky: tuning.sky, creature: design };
  const looks = animals ? { animals: animals.looks } : {};
  post(() => company.hear({ ...joined, ...about, ...looks }, now));
  const frame = (push: Push) => {
    now += FRAME;
    while (underWay[0] && underWay[0].due <= now) underWay.shift()?.arrive();
    const steps = company.pass(FRAME, push, now);
    if (steps) post(() => world.receive(you, steps));
    sinceTick += FRAME;
    if (sinceTick < TICK - 1e-9) return;
    sinceTick -= TICK;
    world.tick();
    animals?.tick(TICK, world.numberedBodies());
    animals?.remember(world.now);
    growing.tick(TICK);
    world.grow(you, growing.sizeOf(1));
    const message = { ...world.seenBy(you), ...(animals && { animals: animals.seen() }) };
    post(() => company.hear(message, now));
  };
  /** Plays for this long, and returns how far the drawn creature went this way in each frame. */
  const play = (seconds: number, push: Push = STILL) => {
    const went: number[] = [];
    for (let i = 0; i < Math.round(seconds / FRAME); i++) {
      const before = company.you();
      frame(push);
      const after = company.you();
      if (before && after) went.push((after.x - before.x) * push.x + (after.z - before.z) * push.z);
    }
    return went;
  };
  play(1);
  const onServer = () => world.placeOf(you) as Place;
  const body = () => world.bodies()[0] as Body;
  return { play, onServer, body, animals, pace, shown: () => company.you() as Place };
}

/** How far this place is from the nearest trunk, beside a creature that needs this much room. */
const clearOfTrunks = ({ x, z }: Place, room: number) =>
  Math.min(...trunksNear(x, z, 3).map((t) => Math.hypot(t.x - x, t.z - z) - t.keep)) - room;

const OPEN: Place = { x: 2, z: 24, heading: 0 };
const bodies: [string, Design][] = [
  ['the first creature', starter],
  ['a tall one on two legs', strider],
  ['one without legs', ribbon],
];

describe.each([0.05, 0.25])('growing up %d s from the server', (delay) => {
  test.each(bodies)('%s walks on without being pulled back, faster and faster', (_, design) => {
    const { play, onServer, shown, pace } = hatchling({ design, start: OPEN, delay });
    const north = { x: 0, z: 1, run: false };
    const south = { x: 0, z: -1, run: false };
    // Up and down the clearing, so that no tree is in the way.
    const legs = Array.from({ length: 8 }, (_, i) => play(4, i % 2 ? south : north).slice(30));
    const grown = pace.walkMetresPerSecond * FRAME;
    for (const leg of legs) expect(Math.min(...leg)).toBeGreaterThan(0);
    expect(legs[0]?.at(-1)).toBeLessThan(grown * 0.75);
    expect(legs[7]?.at(-1)).toBeCloseTo(grown, 3);
    expect(Math.max(...legs.flat())).toBeLessThan(grown * 1.05);
    // Whatever is left of small corrections fades, also without growing.
    play(2);
    expect(far(shown(), onServer())).toBeLessThan(0.01);
  });
});

/** The two trunks in the valley that leave the least room between them, and the middle of it. */
function narrowestGap(): Place {
  let least = { gap: Number.POSITIVE_INFINITY, x: 0, z: 0 };
  for (let x = -180; x < 180; x += 6)
    for (let z = -180; z < 180; z += 6) {
      const near = trunksNear(x, z, 8);
      for (const [i, a] of near.entries())
        for (const b of near.slice(i + 1)) {
          const apart = Math.hypot(a.x - b.x, a.z - b.z);
          const gap = apart - a.keep - b.keep;
          if (gap >= least.gap) continue;
          const share = (a.keep + gap / 2) / apart;
          least = { gap, x: a.x + (b.x - a.x) * share, z: a.z + (b.z - a.z) * share };
        }
    }
  return { x: least.x, z: least.z, heading: 0 };
}

const ways = [
  { x: 1, z: 0, run: false },
  { x: 0, z: 1, run: false },
  { x: -1, z: 0, run: false },
  { x: 0, z: -1, run: false },
];

test.each([...bodies, ['a very wide one', wide] as const])(
  '%s that grows up standing between the two closest trunks is clear of both, and walks away',
  (_, design) => {
    const start = narrowestGap();
    for (const way of ways) {
      const { play, body, onServer, shown } = hatchling({ design, start });
      play(CHILDHOOD + 1);
      expect(body().room).toBe(paceOf(design).roomMetres);
      expect(clearOfTrunks(onServer(), body().room)).toBeGreaterThan(-0.001);
      expect(far(shown(), onServer())).toBeLessThan(0.001);
      const from = onServer();
      play(4, way);
      expect(far(from, onServer())).toBeGreaterThan(2);
    }
  },
);

test('one that grows up right beside a trunk is moved aside a little at a time, and never jumps', () => {
  const gap = narrowestGap();
  const [trunk] = trunksNear(gap.x, gap.z, 5);
  if (!trunk) throw new Error('There is no trunk');
  const { play, onServer, shown, body } = hatchling({
    design: wide,
    start: { x: trunk.x + trunk.keep, z: trunk.z, heading: 0 },
  });
  let before = shown();
  let furthest = 0;
  for (let second = 0; second < CHILDHOOD; second += FRAME) {
    play(FRAME);
    furthest = Math.max(furthest, far(before, shown()));
    before = shown();
  }
  expect(clearOfTrunks(onServer(), body().room)).toBeGreaterThan(-0.001);
  expect(furthest).toBeLessThan(0.05);
});

test('one that grows up beside an animal can walk away from it, whichever way', () => {
  for (const way of ways) {
    const first = hatchling({ start: OPEN, hasAnimals: true }).animals?.bodiesAt(undefined)[0];
    if (!first) throw new Error('There are no animals');
    const beside = first.room + 0.2;
    const start = {
      x: first.x + Math.cos(first.heading) * beside,
      z: first.z - Math.sin(first.heading) * beside,
      heading: first.heading,
    };
    const { play, onServer, body, animals } = hatchling({ start, hasAnimals: true });
    play(CHILDHOOD);
    const from = onServer();
    play(5, way);
    expect(far(from, onServer())).toBeGreaterThan(2);
    const gaps = animals?.bodiesAt(undefined).map((animal) => gapBetween(body(), animal)) ?? [];
    expect(Math.min(...gaps)).toBeGreaterThan(-0.25);
  }
});

test('one that swims while it grows gets across without being pulled back, and ends up as fast as it is made', () => {
  const start = { x: 45, z: 150, heading: Math.PI };
  const { play, onServer, shown, pace } = hatchling({ start, delay: 0.25 });
  const down = { x: 0, z: -1, run: false };
  const isDeep = () =>
    (theValley().waterAt(onServer().x, onServer().z)?.depth ?? 0) >
    (pace.swimming?.draughtMetres ?? 0);
  expect(isDeep()).toBe(true);
  const early = play(3, down).slice(30);
  expect(Math.min(...early)).toBeGreaterThan(0);
  expect(Math.max(...early)).toBeLessThan(tuning.swimming.metresPerSecond * FRAME * 0.75);
  play(CHILDHOOD, { x: 0, z: 1, run: false });
  play(2);
  expect(far(shown(), onServer())).toBeLessThan(0.01);
});
