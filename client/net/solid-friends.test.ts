import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { type Body, gapBetween } from '@terrain/shared/movement/bodies-apart.ts';
import { NO_SIZE } from '@terrain/shared/movement/body-size.ts';
import type { Place, Push } from '@terrain/shared/movement/walk.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider } from '@terrain/shared/testing/examples.ts';
import { nearestTrunk, trunksNear } from '@terrain/shared/world/trunks.ts';
import { describe, expect, test } from 'vitest';
import { gettingAbout } from '../../server/getting-about.ts';
import { type Child, FRAME, type Link, playing, type Shown } from '../testing/moving/playing.ts';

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
