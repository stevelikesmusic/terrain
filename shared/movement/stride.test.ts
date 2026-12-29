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

  test('all legs keep one rhythm, so the shortest that walks sets the stride', () => {
    const uneven = withLegs({ along: 0, length: 900 }, { along: 100, length: 500 });
    expect(stride(uneven)).toBeCloseTo(1, 6);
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

  test('a leg just half as long as the others still walks', () => {
    const uneven = withLegs(
      { along: 0, length: 700, around: 90 },
      { along: 100, length: 350, around: 90 },
    );
    expect(stride(uneven)).toBeCloseTo(0.7, 6);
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

describe('legs that do not reach the ground', () => {
  // Trundler's rump is 360 mm wide and just as high, and its waist, 240 to 380 mm from the rump, only 150 mm.
  test.each([
    ['longer than the belly is deep', { along: 10, length: 190, around: 90 }, 0.38],
    ['exactly as long as the belly is deep', { along: 10, length: 180, around: 90 }, 0],
    ['too short for the belly', { along: 10, length: 170, around: 90 }, 0],
    ['just as short, at the thin waist', { along: 45, length: 170, around: 90 }, 0.34],
    ['just as short, but attached lower down', { along: 10, length: 170, around: 120 }, 0.34],
    ['longer, but attached higher up', { along: 10, length: 190, around: 60 }, 0],
  ])('a leg %s', (_, leg, metres) => {
    expect(stride(withLegs(leg))).toBeCloseTo(metres, 6);
  });

  test('a flat body needs shorter legs than a round one', () => {
    const flat = change(withLegs({ along: 10, length: 170, around: 90 }), (d) => {
      for (const segment of d.spine) segment.depth = 60;
    });
    expect(stride(flat)).toBeCloseTo(0.34, 6);
  });

  test('a leg at the very front belongs to the last part of the back', () => {
    const front = { length: 100, around: 90 };
    expect(stride(withLegs({ along: 100, ...front }))).toBeCloseTo(0.2, 6);
  });
});
