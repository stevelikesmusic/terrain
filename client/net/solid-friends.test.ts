import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import type { Passing } from '@terrain/shared/movement/among-players.ts';
import { type Body, gapBetween } from '@terrain/shared/movement/bodies-apart.ts';
import { NO_SIZE } from '@terrain/shared/movement/body-size.ts';
import type { Place, Push } from '@terrain/shared/movement/walk.ts';
import type { ServerMessage } from '@terrain/shared/protocol/messages.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider } from '@terrain/shared/testing/examples.ts';
import { nearestTrunk, trunksNear } from '@terrain/shared/world/trunks.ts';
import { describe, expect, test } from 'vitest';
import { Animals } from '../../server/animals/animals.ts';
import { type Kind, kinds } from '../../server/animals/kinds.ts';
import { gettingAbout } from '../../server/getting-about.ts';
import map from '../../shared/world/valley.json' with { type: 'json' };
import { eightLegs } from '../testing/moving/different.ts';
import { type Child, FRAME, type Link, playing, type Shown } from '../testing/moving/playing.ts';
import { Company } from './company.ts';

const paceOf = gettingAbout(tuning);
const STILL: Push = { x: 0, z: 0, run: false };
const good: Link = { delay: 0.005, uneven: 0.005 };
const slow: Link = { delay: 0.12, uneven: 0.02 };
const links: [string, Link][] = [
  ['good', good],
  ['slow', slow],
];
/** Open ground without a tree in reach. */
const at = (x: number, z: number, heading = 0): Place => ({ x, z, heading });

const child = (from: Place, push: Child['push'], design: Design = starter): Child => ({
  ...{ from, push, design },
  pace: paceOf(design),
});
/** Pushes this way from the first second on, which is for getting to know the network, until so many seconds. */
const go =
  (x: number, z: number, { run = false, until = Number.POSITIVE_INFINITY } = {}): Child['push'] =>
  (seconds) =>
    seconds > 1 && seconds < until ? { x, z, run } : STILL;
const stand: Child['push'] = () => STILL;
/** Pushes straight at the place that is asked for. */
const towards =
  (spot: () => Place, run = false): Child['push'] =>
  (seconds, you) => {
    const [x, z] = [spot().x - you.x, spot().z - you.z];
    const far = Math.hypot(x, z);
    return seconds > 1 && far > 0.05 ? { x: x / far, z: z / far, run } : STILL;
  };

const far = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.z - b.z);
const last = (frames: Shown[]) => frames.at(-1) as Shown;
/** How far a creature is from touching another, as animals are kept out of. Below nothing, it is in it. */
const gap = (you: Place, friend: Place, one: Child, other: Child) =>
  gapBetween({ ...you, behind: 0, ahead: 0, room: one.pace.roomMetres ?? 0 }, {
    ...friend,
    ...(other.pace.size ?? NO_SIZE),
  } as Body);
/** The least gap between two of them that the first sees. */
const nearest = (frames: Shown[], one: Child, other: Child) =>
  Math.min(
    ...frames.flatMap(({ you, friends }) =>
      [...friends.values()].map((f) => gap(you, f, one, other)),
    ),
  );
/** Nobody is thrown or pulled back: each frame goes as far as the legs do, and no further. */
function expectEven(frames: Shown[], { pace }: Child, run: boolean) {
  const most = (run ? pace.runMetresPerSecond : pace.walkMetresPerSecond) * FRAME;
  const moves = frames.slice(1).map(({ you }, i) => far((frames[i] as Shown).you, you));
  expect(Math.max(...moves)).toBeLessThan(most * 1.15);
}

const shapes: [string, Design][] = [
  ['the first creature', starter],
  ['a tall one', strider],
  ['a long one without legs', ribbon],
  ['one with eight legs', eightLegs],
];

describe.each(links)('two friends over a %s link', (name, link) => {
  test.each(shapes)('who walk at each other go past (%s)', (_, design) => {
    const [one, two] = [
      child(at(2, 20), go(0, 1), design),
      child(at(2.1, 30, Math.PI), go(0, -1), design),
    ];
    const [a = [], b = []] = playing([one, two], link, 7);
    expect(last(a).real.z).toBeGreaterThan(31);
    expect(last(b).real.z).toBeLessThan(19);
    // Neither can know where the other has turned to in the meantime.
    const most = name === 'good' ? 0.15 : 0.6;
    expect(nearest(a, one, two)).toBeGreaterThan(-most);
    for (const [frames, who] of [
      [a, one],
      [b, two],
    ] as const)
      expectEven(frames, who, false);
  });

  test('who run side by side stay as they are', () => {
    const [one, two] = [
      child(at(2, 15), go(0, 1, { run: true })),
      child(at(3.4, 15), go(0, 1, { run: true })),
    ];
    const [a = [], b = []] = playing([one, two], link, 4);
    expect(last(a).real.x).toBeCloseTo(2, 5);
    expect(last(b).real.x).toBeCloseTo(3.4, 5);
  });

  test('one of whom stands still: the other goes round, and the one who stands is never moved', () => {
    const [one, two] = [child(at(2, 20), go(0, 1)), child(at(2, 24, Math.PI / 2), stand)];
    const [a = [], b = []] = playing([one, two], link, 5);
    expect(last(a).real.z).toBeGreaterThan(26);
    expect(nearest(a, one, two)).toBeGreaterThan(-0.02);
    for (const { you, real } of b) expect([you, real]).toEqual([two.from, two.from]);
  });

  test('one of whom follows the other and stops where they stop, beside them', () => {
    let leads = at(2, 24);
    const lead = child(leads, go(0, 1, { until: 3 }));
    const follow = child(
      at(2, 20),
      towards(() => leads),
    );
    const leader = {
      ...lead,
      push: (seconds: number, you: Place) => {
        leads = you;
        return lead.push(seconds, you);
      },
    };
    const [, b = []] = playing([leader, follow], link, 6);
    expect(gap(last(b).real, leads, follow, lead)).toBeLessThan(0.4);
    expect(gap(last(b).real, leads, follow, lead)).toBeGreaterThan(-0.02);
  });

  test('who run into each other and let go come apart by their own steps, without a jump', () => {
    const run = { run: true, until: 1.75 };
    const [one, two] = [child(at(2, 20), go(0, 1, run)), child(at(2, 30, Math.PI), go(0, -1, run))];
    const [a = [], b = []] = playing([one, two], link, 5);
    expect(gap(last(a).real, last(b).real, one, two)).toBeGreaterThan(-0.02);
    for (const [frames, who] of [
      [a, one],
      [b, two],
    ] as const) {
      expectEven(frames, who, true);
      expect(far(last(frames).you, last(frames).real)).toBeLessThan(0.01);
    }
  });
});

/** Two trunks with a gap that one creature fits through, and the way across them. */
function narrows() {
  const all = trunksNear(0, 0, 230);
  for (const one of all)
    for (const two of all) {
      const wide = Math.hypot(one.x - two.x, one.z - two.z);
      if (wide < 2.6 || wide > 3.4) continue;
      const middle = { x: (one.x + two.x) / 2, z: (one.z + two.z) / 2 };
      const way = { x: (one.z - two.z) / wide, z: (two.x - one.x) / wide };
      const isOpen = [-3, 3].every((metres) => {
        const { x, z } = { x: middle.x + way.x * metres, z: middle.z + way.z * metres };
        const trunk = nearestTrunk(x, z, 0);
        return !trunk || Math.hypot(trunk.x - x, trunk.z - z) - trunk.keep > 1.5;
      });
      if (isOpen) return { middle, way };
    }
  throw new Error('No two trunks stand like that');
}

test('one who starts to eat inside a friend stays there, and does not step out', () => {
  const friend = child(at(2, 24, Math.PI / 2), stand);
  const company = new Company();
  const one = child(at(2.3, 24.1), stand);
  const heading = 0;
  const welcome: ServerMessage = {
    ...{ type: 'welcome', you: 1, tickSeconds: 1 / 30, pace: one.pace, turn: 1, sky: tuning.sky },
    ...{ creature: starter, friendsBehindSeconds: 0.1 },
    friends: [{ id: 2, creature: starter, size: friend.pace.size ?? NO_SIZE }],
  };
  const hear = (tick: number) =>
    company.hear(
      {
        type: 'world',
        tick,
        confirmed: 0,
        players: [
          { id: 1, x: 2.3, z: 24.1, heading },
          { id: 2, ...friend.from },
        ],
      },
      100 + tick / 30,
    );
  company.hear(welcome, 100);
  hear(1);
  company.pass(1 / 30, { x: 0, z: 0.01, run: false }, 100.1);
  const wait = (from: number, ticks: number) =>
    Array.from({ length: ticks }, (_, i) => company.pass(1 / 30, STILL, from + i / 30)).at(-1);
  const lets = wait(100.13, 15);
  expect(lets?.steps.at(-1)).toMatchObject({ out: true });
  company.stay();
  const before = company.you();
  company.pass(1 / 30, STILL, 100.16);
  company.pass(1 / 30, STILL, 100.2);
  expect(far(company.you() as Place, before as Place)).toBeLessThan(0.06);
  expect(company.pass(1 / 30, STILL, 100.23)?.steps.length).toBe(lets?.steps.length);
});

test.each([
  ['beside a friend', 1],
  ['with a friend in them', 0.3],
])('one who pushed and let go %s soon has nothing more to say to the server', (_, metres) => {
  const one = child(at(2, 24), stand);
  const company = new Company();
  const { size = NO_SIZE } = one.pace;
  company.hear(
    {
      ...{ type: 'welcome', you: 1, tickSeconds: 1 / 30, pace: one.pace, turn: 1, sky: tuning.sky },
      ...{ creature: starter, friendsBehindSeconds: 0.1 },
      friends: [{ id: 2, creature: starter, size }],
    },
    100,
  );
  const hear = (tick: number, confirmed: number, passing?: Passing) =>
    company.hear(
      {
        ...{ type: 'world', tick, confirmed, ...(passing && { passing }) },
        players: [
          { id: 1, ...one.from },
          { id: 2, ...at(2 + metres, 24) },
        ],
      },
      100 + tick / 30,
    );
  hear(1, 0, { pushed: 1, clear: 0 });
  const said = Array.from({ length: 60 }, (_, i) => {
    const steps = company.pass(1 / 30, STILL, 100.1 + i / 30)?.steps ?? [];
    return steps.at(-1)?.number ?? 0;
  });
  // It stands until that is forgotten, and nothing after that.
  expect(Math.max(...said)).toBeGreaterThan(35);
  expect(Math.max(...said)).toBeLessThan(62);
  hear(70, Math.max(...said));
  expect(company.pass(1 / 30, STILL, 103)).toBeUndefined();
});

test('two who swim at each other go past in the water too', () => {
  const pond = map.ponds[0] as (typeof map.ponds)[number];
  const [one, two] = [
    child(at(pond.x, pond.z - 3), go(0, 1)),
    child(at(pond.x + 0.1, pond.z + 3, Math.PI), go(0, -1)),
  ];
  const [a = [], b = []] = playing([one, two], slow, 7);
  expect(last(a).real.z).toBeGreaterThan(pond.z + 1);
  expect(last(b).real.z).toBeLessThan(pond.z - 1);
  expect(nearest(a, one, two)).toBeGreaterThan(-0.4);
});

test('an animal between two players gets out, and neither of them is held by it', () => {
  const kind = kinds[0] as Kind;
  const animals = new Animals([kind], { tuning, paceOf, chance: () => 0.5 });
  const [animal] = animals.seen();
  if (!animal) throw new Error('No animal lives here');
  const near = () => animals.seen()[0] as Place;
  const [one, two] = [
    child(at(animal.x - 5, animal.z), (seconds, you) =>
      seconds > 5 ? go(0, 1)(seconds, you) : towards(near)(seconds, you),
    ),
    child(at(animal.x + 5, animal.z), (seconds, you) =>
      seconds > 5 ? go(0, 1)(seconds, you) : towards(near)(seconds, you),
    ),
  ];
  const [a = [], b = []] = playing([one, two], good, 9, animals);
  for (const [frames, who] of [
    [a, one],
    [b, two],
  ] as const) {
    const pushed = frames.filter((_, i) => i * FRAME > 5);
    expect(last(frames).real.z - (pushed[0] as Shown).real.z).toBeGreaterThan(4);
    expectEven(frames, who, false);
  }
  const others = [last(a).real, last(b).real];
  for (const other of others)
    expect(
      gapBetween(
        { ...near(), ...animals.looks[0]?.size } as Body,
        { ...other, ...one.pace.size } as Body,
      ),
    ).toBeGreaterThan(-0.05);
});

describe('nobody can be shut in', () => {
  test.each(links)('by two friends in a gap between two trunks, over a %s link', (_, link) => {
    const { middle, way } = narrows();
    const turn = Math.atan2(way.x, way.z);
    const spot = (metres: number) => at(middle.x + way.x * metres, middle.z + way.z * metres, turn);
    let caught = spot(0);
    const pushes = go(way.x, way.z);
    const victim: Child = {
      ...child(spot(0), pushes),
      push(seconds, you) {
        caught = you;
        // They have hold of them by then.
        return seconds > 3 ? pushes(seconds, you) : STILL;
      },
    };
    const before = child(
      spot(2.2),
      towards(() => caught),
    );
    const behind = child(
      spot(-2.2),
      towards(() => caught),
    );
    const [frames = []] = playing([victim, before, behind], link, 9);
    expect(far(last(frames).real, victim.from)).toBeGreaterThan(3);
    expectEven(frames, victim, false);
  });

  test('and a ring of friends who only stand there holds for a second and a half, not longer', () => {
    const ring = Array.from({ length: 8 }, (_, i) => {
      const around = (i * Math.PI) / 4;
      return child(
        at(2 + Math.sin(around) * 1.4, 24 + Math.cos(around) * 1.4, around + Math.PI / 2),
        stand,
      );
    });
    const victim = child(at(2, 24), go(0, 1));
    const [frames = [], ...others] = playing([victim, ...ring], slow, 6);
    const out = frames.findIndex(({ real }) => far(real, victim.from) > 2.5);
    expect(out * FRAME).toBeGreaterThan(2.5);
    expect(out * FRAME).toBeLessThan(5);
    for (const [i, friend] of others.entries()) expect(last(friend).real).toEqual(ring[i]?.from);
  });
});

/** What thumbs do: one key or several in turn, held or tapped, and a thumb that goes round on a phone. */
const keys: Record<string, [number, number]> = { w: [0, 1], a: [1, 0], s: [0, -1], d: [-1, 0] };
const mash =
  (order: string, on: number, off: number, run = false): Child['push'] =>
  (seconds) => {
    const pressed = Math.floor(seconds / (on + off)) % order.length;
    const [x, z] = keys[order[pressed] as string] as [number, number];
    return seconds % (on + off) < on ? { x, z, run } : STILL;
  };
const thumbRound =
  (every: number, drift: number): Child['push'] =>
  (seconds) => {
    const turn = (2 * Math.PI * seconds) / every;
    const [x, z] = [Math.sin(turn), Math.cos(turn) + drift];
    const long = Math.hypot(x, z) || 1;
    return { x: x / long, z: z / long, run: false };
  };
const ways: [string, Child['push']][] = [
  ['holds one key', mash('w', 1, 0)],
  ['taps it', mash('w', 0.4, 0.1)],
  ['taps it quickly', mash('w', 0.2, 0.2)],
  ['mashes two keys', mash('wd', 0.25, 0.1)],
  ['mashes two keys more slowly', mash('wd', 0.5, 0.1)],
  ['mashes three keys', mash('wdwa', 0.25, 0.1)],
  ['mashes three keys while running', mash('wdwa', 0.25, 0.1, true)],
  ['mashes three keys more slowly', mash('wdwa', 0.5, 0.1)],
  ['mashes all four', mash('wwdwas', 0.3, 0.05)],
  ['goes round with a thumb', thumbRound(1.5, 0.7)],
];
const later =
  (push: Child['push'], from = 1): Child['push'] =>
  (seconds, you) =>
    seconds > from ? push(seconds - from, you) : STILL;
/** Friends who stand in a ring round 2, 24. */
const ringOf = (many: number, metres: number) =>
  Array.from({ length: many }, (_, i) => {
    const around = (i * 2 * Math.PI) / many;
    const [x, z] = [2 + Math.sin(around) * metres, 24 + Math.cos(around) * metres];
    return child(at(x, z, around + Math.PI / 2), stand);
  });
/** Seconds of pushing after which the first of them is this far from where they were. */
const outAfter = (frames: Shown[], from: Place, metres: number) => {
  const out = frames.findIndex(({ real }) => far(real, from) > metres);
  return out < 0 ? Number.POSITIVE_INFINITY : out * FRAME - 1;
};

test('a long friend who fills the gap between two trunks is got through by pushing on', () => {
  const { middle, way } = narrows();
  const turn = Math.atan2(way.x, way.z);
  const friend = child(at(middle.x, middle.z, turn + Math.PI / 2), stand, ribbon);
  const from = at(middle.x - way.x * 2.5, middle.z - way.z * 2.5, turn);
  const [frames = []] = playing(
    [
      child(
        from,
        later(() => ({ ...way, run: false })),
      ),
      friend,
    ],
    good,
    8,
  );
  const held = frames.findIndex(({ isThrough }) => isThrough);
  expect(held * FRAME - 1).toBeGreaterThan(1.5);
  expect(outAfter(frames, from, 5)).toBeLessThan(6);
});

describe.each(links)('over a %s link, a child who', (_, link) => {
  test.each(ways)('%s gets out of any ring of friends, and none of them is moved', (_, push) => {
    for (const [many, metres] of [
      [4, 1.1],
      [6, 1.1],
      [8, 1.4],
    ] as const) {
      const [victim, ring] = [child(at(2, 24), later(push)), ringOf(many, metres)];
      const [frames = [], ...others] = playing([victim, ...ring], link, 9);
      expect(outAfter(frames, victim.from, 2)).toBeLessThan(6.5);
      expectEven(frames, victim, true);
      for (const [i, friend] of others.entries()) expect(last(friend).real).toEqual(ring[i]?.from);
    }
  });

  test.each(ways)('%s gets out between two trunks and two friends', (_, push) => {
    const { middle, way } = narrows();
    const turn = Math.atan2(way.x, way.z);
    const spot = (metres: number, aside = 0) =>
      at(middle.x + way.x * metres, middle.z + way.z * metres, turn + aside);
    const along: Child['push'] = (seconds, you) => {
      const { x, z, run } = push(seconds, you);
      return { x: x * way.z + z * way.x, z: z * way.z - x * way.x, run };
    };
    const friends = [1.3, -1.3].map((metres) => child(spot(metres, Math.PI / 2), stand));
    const victim = child(spot(0), later(along));
    const [frames = []] = playing([victim, ...friends], link, 9);
    expect(outAfter(frames, victim.from, 2)).toBeLessThan(6.5);
  });

  test.each(ways)('%s in the open is never let through friends who leave room', (_, push) => {
    for (const from of openPlaces) {
      const [frames = []] = playing([child(from, later(push)), ...roomy()], link, 9);
      expect(frames.some(({ isThrough }) => isThrough)).toBe(false);
    }
  });
});

/** Any of the four keys, each for a tenth to four tenths of a second. Every seed gives other ones. */
const anyKeys = (seed: number): Child['push'] => {
  let state = seed * 7919;
  const chance = () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
  let [until, push] = [0, STILL];
  return (seconds) => {
    if (seconds >= until) {
      until = seconds + 0.1 + chance() * 0.3;
      const [x, z] = keys['wasd'[Math.floor(chance() * 4)] as string] as [number, number];
      push = chance() < 0.25 ? STILL : { x, z, run: false };
    }
    return push;
  };
};

test.each(links)(
  'over a %s link, a child who presses any keys gets out of a ring of six',
  (_, link) => {
    const seconds = Array.from({ length: 20 }, (_, seed) => {
      const victim = child(at(2, 24), later(anyKeys(seed + 1)));
      const [frames = []] = playing([victim, ...ringOf(6, 1.1)], link, 16);
      return outAfter(frames, victim.from, 2);
    }).sort((a, b) => a - b);
    // Even with nobody there, one in ten takes nearly five seconds, since they go to and fro.
    expect(seconds[9]).toBeLessThan(4.5);
    expect(seconds[17]).toBeLessThan(6);
    expect(seconds[19]).toBeLessThan(7);
  },
);

const openPlaces = [at(2, 24), at(2.6, 22.5), at(1.2, 25.5)];
/** Friends who stand about, with room between them. */
const roomy = () =>
  [at(2, 24.9, 1), at(4.6, 23, 0), at(-1.2, 27.2, 2), at(2.5, 28.5, 0.5)].map((place) =>
    child(place, stand),
  );

test('these friends do leave room: whoever goes one way gets round them', () => {
  for (const from of openPlaces)
    for (let i = 0; i < 8; i++) {
      const [x, z] = [Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)];
      const push = later(() => ({ x, z, run: false }));
      const [frames = []] = playing([child(from, push), ...roomy()], good, 6);
      expect(outAfter(frames, from, 5)).toBeLessThan(4);
      expect(frames.some(({ isThrough }) => isThrough)).toBe(false);
    }
});
