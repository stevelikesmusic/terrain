import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { type Body, gapBetween } from '@terrain/shared/movement/bodies-apart.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { describe, expect, test } from 'vitest';
import { Animals } from '../../server/animals/animals.ts';
import { kinds } from '../../server/animals/kinds.ts';
import { gettingAbout } from '../../server/getting-about.ts';
import { World } from '../../server/world.ts';
import { different } from '../testing/moving/different.ts';
import { Company } from './company.ts';

const TICK = 1 / tuning.connection.ticksPerSecond;
const FRAME = 1 / 60;
const paceOf = gettingAbout(tuning);
const pace = paceOf(starter);

/** The same uneven numbers from 0 to 1 every time. */
function chances(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

interface Link {
  /** One way, in seconds, and how much more than that it can be. */
  delay: number;
  uneven: number;
}

interface Chase {
  link: Link;
  run: boolean;
  seed: number;
  seconds: number;
  design?: Design;
  /** Keys and the stick push fully, also at an animal that is close. Otherwise the player eases off beside it. */
  isFull?: boolean;
}

/** One player on a real device chases the nearest animal of a real server for a while. Says what each frame shows. */
function chase({
  link: { delay, uneven },
  run,
  seed,
  seconds,
  design = starter,
  isFull = false,
}: Chase) {
  const pace = paceOf(design);
  const { roomMetres: room = 0 } = pace;
  const chance = chances(seed);
  const animals = new Animals(kinds, { tuning, paceOf, chance });
  const world = new World({
    ...tuning.connection,
    pace,
    bodiesAt: (tick) => animals.bodiesAt(tick),
  });
  const company = new Company();
  let now = 100;
  const wire = () => {
    const underWay: { due: number; arrive: () => void }[] = [];
    let last = 0;
    return {
      post(arrive: () => void) {
        // Messages never overtake each other.
        last = Math.max(last, now + delay + chance() * uneven);
        underWay.push({ due: last, arrive });
      },
      deliver() {
        while (underWay[0] && underWay[0].due <= now) underWay.shift()?.arrive();
      },
    };
  };
  const [up, down] = [wire(), wire()];
  const welcome = {
    ...world.join({ x: 2, z: 24, heading: 0 }, pace),
    ...{ turn: 1, friendsBehindSeconds: tuning.connection.friendsBehindSeconds },
    ...{ sky: tuning.sky, creature: design, animals: animals.looks },
  };
  down.post(() => company.hear(welcome, now));
  const size = animals.looks[0]?.size;
  if (!size) throw new Error('Nobody knows how big they are');
  const frames: { you: Place; gap: number; far: number }[] = [];
  for (let frame = 0; frame < seconds / FRAME; frame++) {
    now += FRAME;
    up.deliver();
    down.deliver();
    if (frame % 2 === 0) {
      world.tick();
      animals.tick(TICK, world.bodies());
      const seen = world.seenBy(welcome.you);
      animals.remember(seen.tick);
      const message = { ...seen, animals: animals.seen() };
      down.post(() => company.hear(message, now));
    }
    const before = company.you();
    const shown = [...company.animals(now).values()].map(({ place }) => ({ ...place, ...size }));
    const near = shown.sort((a, b) => far(before, a) - far(before, b))[0];
    const still = { x: 0, z: 0, run: false };
    // The first moments are for getting to know the network.
    const isOff = frame > 60 && before && near;
    const push = isOff ? { x: near.x - before.x, z: near.z - before.z, run } : still;
    const long = Math.max(isFull ? 0.001 : 1, Math.hypot(push.x, push.z));
    const steps = company.pass(FRAME, { x: push.x / long, z: push.z / long, run }, now);
    if (steps) up.post(() => world.receive(welcome.you, steps));
    const you = company.you();
    if (you && isOff) frames.push({ you, gap: gapTo(you, near, room), far: far(you, near) });
  }
  return frames;
}
const gapTo = (place: Place, body: Body, room: number) =>
  gapBetween({ ...place, behind: 0, ahead: 0, room }, body);
const far = (a: Place | undefined, b: Place) => (a ? Math.hypot(a.x - b.x, a.z - b.z) : 0);

describe.each([
  ['good', { delay: 0.005, uneven: 0.005 }, 0.0001],
  ['slow', { delay: 0.12, uneven: 0.01 }, 0.02],
  // Someone who runs round a walking animal crosses its way once a second, and it hears of that over half a second later.
  ['very slow and uneven', { delay: 0.25, uneven: 0.08 }, 0.1],
])('chasing an animal over a %s link', (_, link, often) => {
  describe.each([
    ['at a walk', false],
    ['at a run', true],
  ])('%s', (_, run) => {
    const days = [1, 2, 3].map((seed) => chase({ link, run, seed, seconds: 30 }));
    const all = days.flat();

    test('nobody sees their creature in the animal, but for a moment when it could not know they were there', () => {
      const deep = (metres: number) => all.filter(({ gap }) => gap < -metres).length / all.length;
      // On a slow link, an animal makes way for where the player was a while ago, and may walk into where they are.
      expect(deep(0.1)).toBeLessThan(often);
      expect(deep(0.25)).toBe(0);
      let stretch = 0;
      let longest = 0;
      for (const { gap } of all) {
        stretch = gap < -0.1 ? stretch + 1 : 0;
        longest = Math.max(longest, stretch);
      }
      // No animal can react before word has gone to the server and come back.
      const thereAndBack = 2 * (link.delay + link.uneven) + tuning.connection.friendsBehindSeconds;
      expect(longest * FRAME).toBeLessThan(thereAndBack);
      // They did meet, or this would say nothing.
      expect(Math.min(...all.map(({ gap }) => gap))).toBeLessThan(0.1);
    });

    test('nobody is thrown or pulled back: each frame goes as far as the legs do, and no further', () => {
      const most = (run ? pace.runMetresPerSecond : pace.walkMetresPerSecond) * FRAME;
      for (const frames of days) {
        const moves = frames.slice(1).map(({ you }, i) => far(frames[i]?.you, you));
        expect(Math.max(...moves)).toBeLessThan(most * 1.1);
      }
    });
  });
});

describe('running after an animal over a slow link, past trees too', () => {
  // A long one, and one with a big head: without a way out of the animal, both are held in it now and then. The first
  // creature is chased above. Eight chases at a time, so that no test takes too long.
  const shapes = [1, 9].flatMap((n) => [1, 9, 17].map((from) => [n, from] as const));
  test.each(shapes)(
    'a body of another shape is never held in it (%s, from chase %s)',
    (n, from) => {
      const design = different[n] as Design;
      const link = { delay: 0.12, uneven: 0.01 };
      for (let seed = from; seed < from + 8; seed++) {
        const frames = chase({ link, run: true, seed, seconds: 20, design, isFull: true });
        expect(Math.min(...frames.map(({ gap }) => gap))).toBeGreaterThan(-0.25);
      }
    },
  );
});
