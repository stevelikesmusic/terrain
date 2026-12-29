import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import type { Design } from '../design/format.ts';
import { parseDesign } from '../design/save.ts';
import { change, partsOf, tuning } from '../testing/bodies.ts';
import { ribbon, strider, trundler } from '../testing/examples.ts';
import { crowdedLegs, randomDesign } from '../testing/random-designs.ts';
import { randomRuns } from '../testing/random-runs.ts';
import { minus, size } from './point.ts';
import { footPlace, hipOf, limbsOf, stanceOf } from './stance.ts';
import { strideMetres } from './stride.ts';
import { trunkAt } from './trunk.ts';

/** Trundler, 700 mm long, with only these pairs of legs. */
const withLegs = (...legs: { along: number; length: number }[]) =>
  change(trundler, (d) => {
    const [leg] = partsOf(d, 'leg');
    if (!leg) return;
    d.parts = d.parts.filter(({ type }) => type !== 'leg' && type !== 'foot');
    legs.forEach((one, i) => {
      d.parts.push({ ...leg, ...one, id: 100 + i });
    });
  });
/** The ids of the legs that carry it, or why it lies down. */
const carriers = (design: Design) => {
  const stance = stanceOf(design);
  return stance.carriedBy === 'legs' ? stance.legs.toSorted() : stance.because;
};

describe('which legs carry a body', () => {
  test.each([
    ['two legs', strider, partsOf(strider, 'leg').map(({ id }) => id)],
    ['six legs', trundler, partsOf(trundler, 'leg').map(({ id }) => id)],
    ['no legs', ribbon, 'no leg reaches'],
    ['legs too short for its belly', withLegs({ along: 50, length: 100 }), 'no leg reaches'],
    ['long legs in the middle', withLegs({ along: 50, length: 700 }), [100]],
    ['short legs, all at the rump', withLegs({ along: 0, length: 200 }), 'no balance'],
    [
      'a leg far shorter than the others',
      withLegs({ along: 0, length: 900 }, { along: 50, length: 150 }, { along: 100, length: 900 }),
      [100, 102],
    ],
  ])('a creature with %s', (_, design, legs) => {
    expect(carriers(design)).toEqual(legs);
  });

  test('a body that cannot balance on its legs has no stride, and slides', () => {
    expect(strideMetres(withLegs({ along: 0, length: 200 }), tuning)).toBe(0);
    expect(strideMetres(withLegs({ along: 50, length: 700 }), tuning)).toBeGreaterThan(0);
  });
});

describe('the ways to stand', () => {
  test('level, with nearly straight legs, when all legs are alike', () => {
    const even = withLegs({ along: 0, length: 600 }, { along: 100, length: 600 });
    const level = change(even, (d) => {
      for (const segment of d.spine) Object.assign(segment, { width: 200, depth: 100, bend: 0 });
    });
    const stance = stanceOf(level);
    const [pose] = stance.carriedBy === 'legs' ? stance.poses : [];
    expect(pose?.tilt).toBeCloseTo(0, 1);
    expect(pose?.height).toBeGreaterThan(0.5);
    expect(pose?.height).toBeLessThan(0.6);
  });

  test('in every one the body is off the ground, its legs reach it, and its weight is between them', async () => {
    const stands = (design: Design) => {
      const stance = stanceOf(design);
      if (stance.carriedBy === 'belly') return;
      for (const { tilt, height } of stance.poses) {
        const trunk = trunkAt(design, tilt, height);
        expect(trunk.lowest).toBeGreaterThan(0);
        const carrying = limbsOf(design).filter(({ id }) => stance.legs.includes(id));
        const feet = carrying.map((limb) => {
          const hip = hipOf(trunk, limb);
          const foot = footPlace(limb, hip, 'legs');
          expect(foot.onGround).toBe(true);
          expect(foot.ankle.y).toBeLessThan(limb.foot.radius + 1e-9);
          expect(size(minus(foot.ankle, hip))).toBeLessThan(limb.length);
          const room = Math.sqrt(limb.length ** 2 - size(minus(foot.ankle, hip)) ** 2);
          return { back: hip.z - room, front: hip.z + room };
        });
        expect(Math.min(...feet.map(({ back }) => back))).toBeLessThan(trunk.weightAt.z);
        expect(Math.max(...feet.map(({ front }) => front))).toBeGreaterThan(trunk.weightAt.z);
      }
    };
    await fc.assert(fc.property(fc.oneof(randomDesign, crowdedLegs), stands), randomRuns(50));
  });
});

describe('dragging one number in the creature builder', () => {
  const NAMES = ['length', 'width', 'depth', 'bend', 'along', 'around', 'knee'];
  /** Every number that shapes the back, the head, the tail, the legs and the feet. */
  const numbersOf = (design: Design) =>
    [...design.spine, ...design.parts].flatMap((piece, i) =>
      Object.keys(piece).flatMap((name) => (NAMES.includes(name) ? [{ i, name }] : [])),
    );
  /** Drags the number at this place in the list until it is one higher, such as a leg 1 mm longer. */
  const drag = (design: Design, which: number) => {
    const numbers = numbersOf(design);
    const { i, name } = numbers[which % numbers.length] as { i: number; name: string };
    const to = (more: number) =>
      change(design, (d) => {
        const piece = [...d.spine, ...d.parts][i] as unknown as Record<string, number>;
        piece[name] = (piece[name] as number) + more;
      });
    return parseDesign(to(1)).ok ? TENTHS.map((tenth) => to(tenth / 10)) : [];
  };
  const TENTHS = Array.from({ length: 11 }, (_, i) => i);
  /** The stride that the longest leg could take on its own. */
  const longest = (design: Design) =>
    (Math.max(...partsOf(design, 'leg').map(({ length }) => length)) / 1000) *
    (tuning.stride.sweep / tuning.stride.onGround);

  test.each([
    ['ordinary', randomDesign],
    ['crowded', crowdedLegs],
  ])('never makes the stride of %s bodies jump', async (_, designs) => {
    const steady = (design: Design, which: number) => {
      if (partsOf(design, 'leg').length === 0) return;
      const strides = drag(design, which).map((one) => strideMetres(one, tuning));
      strides.slice(1).forEach((stride, i) => {
        expect(Math.abs(stride - (strides[i] as number)) / longest(design)).toBeLessThan(0.1);
      });
    };
    await fc.assert(fc.property(designs, fc.nat(), steady), randomRuns(100));
  });

  test('a middle pair that grows until it walks changes the stride little by little', () => {
    const strides = Array.from({ length: 321 }, (_, i) => {
      const middle = { along: 50, length: 100 + i };
      const design = withLegs({ along: 0, length: 420 }, middle, { along: 100, length: 420 });
      return strideMetres(design, tuning);
    });
    strides.slice(1).forEach((stride, i) => {
      expect(Math.abs(stride - (strides[i] as number))).toBeLessThan(0.02);
    });
  });
});
