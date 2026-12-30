import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { ribbon } from '@terrain/shared/testing/examples.ts';
import { describe, expect, test } from 'vitest';
import { kinds } from '../../server/animals/kinds.ts';
import { quickStanding } from './standing.ts';
import { Stroll } from './strolling.ts';

const FRAME = 1 / 60;
const here = { x: 3, z: -2, heading: 0.7 };
const groundAt = (x: number, z: number) => ({ height: 0.1 * x - 0.05 * z });
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const animals = kinds.map(({ temper, design }) => [temper, design] as const);

/** A creature that stands on a slope. `go` gives where its nose is and which way it looks, in every frame. */
function creature(design: Design) {
  const stroll = new Stroll(quickStanding(design), { random: () => 0.5 });
  const go = (seconds: number, mind?: Parameters<Stroll['go']>[3]) =>
    Array.from({ length: Math.round(seconds / FRAME) }, () => {
      stroll.go(FRAME, here, groundAt, mind);
      const skull = stroll.volumes.find(({ of }) => of === 'head');
      if (!skull) throw new Error('It has no head');
      const inWorld = ({ x, y, z }: { x: number; y: number; z: number }) =>
        stroll.at.clone().set(x, y, z).applyQuaternion(stroll.turn).add(stroll.at);
      const [neck, nose] = [inWorld(skull.from), inWorld(skull.to)];
      return {
        nose,
        above: nose.y - skull.toRadius - groundAt(nose.x, nose.z).height,
        looks: Math.atan2(nose.x - neck.x, nose.z - neck.z),
        rises: Math.asin((nose.y - neck.y) / nose.distanceTo(neck)),
      };
    });
  return { go };
}
const last = <T>(list: T[]) => list.at(-1) as T;

describe.each(animals)('an animal of the %s', (_, design) => {
  test('has its mouth at the grass while it eats, and never in the ground', () => {
    const { go } = creature(design);
    const before = last(go(1)).above;
    go(3, { eats: true });
    const eating = go(5, { eats: true }).map(({ above }) => above);
    expect(Math.max(...eating)).toBeLessThan(0.15);
    expect(Math.min(...eating)).toBeGreaterThan(-0.05);
    expect(last(go(3)).above).toBeGreaterThan(before - 0.12);
  });

  test('looks at someone beside it, and lifts its head from the grass for that', () => {
    const { go } = creature(design);
    const before = last(go(1)).above;
    go(3, { eats: true });
    for (const side of [1, -1]) {
      const way = here.heading + side;
      const you = { x: here.x + 5 * Math.sin(way), z: here.z + 5 * Math.cos(way) };
      const seen = last(go(2, { watches: you }));
      expect(Math.abs(wrap(seen.looks - way))).toBeLessThan(0.3);
      expect(seen.above).toBeGreaterThan(before - 0.12);
    }
  });

  test('moves its head softly from one to the other', () => {
    const { go } = creature(design);
    const behind = { x: here.x, z: here.z - 4 };
    const noses = [
      ...go(1),
      ...go(2, { eats: true }),
      ...go(2, { watches: behind }),
      ...go(2, { eats: true }),
    ].map(({ nose }) => nose);
    const moves = noses.slice(1).map((nose, i) => nose.distanceTo(noses[i] ?? nose));
    // As fast as someone walks.
    expect(Math.max(...moves) / FRAME).toBeLessThan(3);
  });
});

test.each<[string, Design]>([
  ['the first creature, with hardly any neck,', starter],
  ['one without legs', ribbon],
])('%s never puts its head into the ground', (_, design) => {
  const { go } = creature(design);
  go(1);
  const down = go(4, { eats: true }).map(({ above }) => above);
  expect(Math.min(...down)).toBeGreaterThan(-0.05);
});
