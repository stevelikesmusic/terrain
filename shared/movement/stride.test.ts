import { describe, expect, test } from 'vitest';
import type { Design } from '../design/format.ts';
import { change, partsOf, tuning, withoutParts } from '../testing/bodies.ts';
import { ribbon, strider, trundler } from '../testing/examples.ts';
import { strideMetres } from './stride.ts';

// Round numbers, so that every length below can be worked out by hand: a leg 1 m long sweeps its foot 0.8 m over the
// ground, which takes it 40% of the time, so the body goes on by 2 m.
const settings = {
  ...tuning,
  stride: { sweep: 0.8, onGround: 0.4, crowdedSweep: 2, leastReach: 0.5 },
};
const stride = (design: Design) => strideMetres(design, settings);

/** Trundler, 700 mm long, with only these pairs of legs: how far along it they sit, and how long they are. */
const withLegs = (...legs: { along: number; length: number; around?: number }[]) =>
  change(trundler, (d) => {
    const [leg] = partsOf(d, 'leg');
    if (!leg) return;
    d.parts = withoutParts(d, 'leg', 'foot').parts;
    legs.forEach((one, i) => {
      d.parts.push({ ...leg, ...one, id: 100 + i });
    });
  });

describe('how far a body goes with one step of every leg', () => {
  test.each([
    ['one pair', strider, 1.44],
    ['three pairs with room', trundler, 0.84],
    ['legs twice as long', withLegs({ along: 50, length: 840 }), 1.68],
    ['no legs', ribbon, 0],
  ])('%s', (_, design, metres) => {
    expect(stride(design)).toBeCloseTo(metres, 6);
  });

  test('all legs keep one rhythm, and the longest set it while shorter ones only tap the ground', () => {
    const uneven = withLegs({ along: 0, length: 900 }, { along: 100, length: 700 });
    expect(stride(uneven)).toBeCloseTo(1.8, 6);
  });

  test('a leg less than half as long as the others hangs, and holds nobody back', () => {
    const pair = [
      { along: 0, length: 700 },
      { along: 100, length: 700 },
    ] as const;
    expect(stride(withLegs(pair[0], { along: 50, length: 200 }, pair[1]))).toBeCloseTo(
      stride(withLegs(...pair)),
      6,
    );
  });

  test('a shorter leg close to a long one leaves it more room, the less it walks', () => {
    // 70 mm apart, so with equal legs a foot sweeps 140 mm. A leg of 75% walks half as much, and one of 50% not at all.
    const pair = (length: number) =>
      stride(withLegs({ along: 45, length: 800 }, { along: 55, length }));
    expect(pair(800)).toBeCloseTo(0.35, 6);
    expect(pair(600)).toBeCloseTo(0.7, 6);
    expect(pair(400)).toBeCloseTo(1.6, 6);
  });

  test('legs close together take shorter steps, and the closest two decide', () => {
    // 20% of 700 mm is 140 mm, so a foot sweeps 280 mm.
    const crowded = withLegs(
      { along: 100, length: 700 },
      { along: 30, length: 700 },
      { along: 50, length: 700 },
    );
    expect(stride(crowded)).toBeCloseTo(0.7, 6);
  });
});

test('a body that balances on none of its legs slides', () => {
  expect(stride(withLegs({ along: 0, length: 200 }))).toBe(0);
});
