import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import type { Design } from '../design/format.ts';
import { parseDesign } from '../design/save.ts';
import { change, partsOf, tuning } from '../testing/bodies.ts';
import { ribbon, strider, trundler } from '../testing/examples.ts';
import { crowdedLegs, randomDesign } from '../testing/random-designs.ts';
import { randomRuns } from '../testing/random-runs.ts';
import { ankleHeight, besideHip, canReach, hipOf, limbsOf, roomAhead, stanceOf } from './stance.ts';
import { strideMetres } from './stride.ts';
import { trunkAt } from './trunk.ts';

/** Trundler, 700 mm long, with only these pairs of legs. */
const withLegs = (...legs: { along: number; length: number; around?: number }[]) =>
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

/** Trundler with a straight, level, round back 700 mm long and 200 mm wide, and these pairs of legs. */
const evenBody = (...legs: Parameters<typeof withLegs>) =>
  change(withLegs(...legs), (d) => {
    for (const segment of d.spine) Object.assign(segment, { width: 200, depth: 100, bend: 0 });
  });

describe('the ways to stand', () => {
  test.each([
    ['half way down its sides', 90, 0],
    // The rump is 70 mm in radius. Legs start at 80% of that, here 30 degrees below its middle.
    ['lower down', 120, 0.028],
  ])('level and with a slight bend in the knees, with equal legs %s', (_, around, higher) => {
    const design = evenBody({ along: 0, length: 600, around }, { along: 100, length: 600, around });
    const stance = stanceOf(design);
    const poses = stance.carriedBy === 'legs' ? stance.poses : [];
    // A leg without a foot ends in a round tip as high as half its own radius.
    const tip = (partsOf(design, 'leg')[0]?.width ?? 0) / 4000;
    expect(poses[0]?.tilt).toBeCloseTo(0, 9);
    expect(poses[0]?.height).toBeCloseTo(0.6 * 0.88 + tip + higher, 9);
    // There is more than one to choose from, for when legs touch in the first.
    expect(poses.length).toBeGreaterThan(5);
  });

  test('head up, with every leg on the ground, when the front legs are far longer', () => {
    const stance = stanceOf(withLegs({ along: 0, length: 200 }, { along: 100, length: 800 }));
    const [pose] = stance.carriedBy === 'legs' ? stance.poses : [];
    expect(stance).toMatchObject({ carriedBy: 'legs', legs: [100, 101] });
    // It takes about this much, in degrees.
    const tilt = ((pose?.tilt ?? 0) * 180) / Math.PI;
    expect(tilt).toBeGreaterThan(20);
    expect(tilt).toBeLessThan(45);
  });

  test('in every one the body is off the ground, its legs reach it, and its weight is between them', async () => {
    const stands = (design: Design) => {
      const stance = stanceOf(design);
      if (stance.carriedBy === 'belly') return;
      for (const { tilt, height } of stance.poses) {
        expect(Math.abs(tilt)).toBeLessThan(Math.PI / 2);
        const trunk = trunkAt(design, tilt, height);
        expect(trunk.lowest).toBeGreaterThan(0);
        const carrying = limbsOf(design).filter(({ id }) => stance.legs.includes(id));
        const feet = carrying.map((limb) => {
          const hip = hipOf(trunk, limb);
          const ankle = besideHip(limb, hip);
          expect(hip.y).toBeGreaterThan(limb.radius);
          const far = Math.hypot(ankle.x - hip.x, ankle.y - hip.y);
          // A leg never quite straightens.
          const reach = 0.96 * limb.length;
          expect(far).toBeLessThanOrEqual(reach);
          const room = Math.sqrt(reach ** 2 - far ** 2);
          return { back: hip.z - room, front: hip.z + room };
        });
        expect(Math.min(...feet.map(({ back }) => back))).toBeLessThan(trunk.weightAt.z);
        expect(Math.max(...feet.map(({ front }) => front))).toBeGreaterThan(trunk.weightAt.z);
      }
    };
    await fc.assert(fc.property(fc.oneof(randomDesign, crowdedLegs), stands), randomRuns(300));
  });
});

test('balance counts a heavy tail where it really hangs, not where it would lie on the ground', () => {
  const heavyTail = change(strider, (d) => {
    for (const leg of partsOf(d, 'leg')) Object.assign(leg, { along: 0, length: 400 });
    for (const tail of partsOf(d, 'tail')) Object.assign(tail, { length: 1500, width: 200 });
  });
  const stance = stanceOf(heavyTail);
  const poses = stance.carriedBy === 'legs' ? stance.poses : [];
  const [limb] = limbsOf(heavyTail) as [ReturnType<typeof limbsOf>[number]];
  expect(poses.length).toBeGreaterThan(0);
  for (const { tilt, height } of poses) {
    const trunk = trunkAt(heavyTail, tilt, height);
    const hip = hipOf(trunk, limb);
    const room = roomAhead(limb, hip, besideHip(limb, hip));
    expect(Math.abs(trunk.weightAt.z - hip.z)).toBeLessThanOrEqual(room);
  }
});

describe('legs under a body', () => {
  test.each([
    ['half way down its side', 90, 0.08, 0.5],
    ['higher up', 60, 0.08 * Math.sin(Math.PI / 3), 0.54],
    ['lower down', 120, 0.08 * Math.sin(Math.PI / 3), 0.46],
  ])('start just inside it, %s', (_, around, x, y) => {
    const design = evenBody({ along: 50, length: 600, around });
    const [limb] = limbsOf(design);
    const hip = hipOf(trunkAt(design, 0, 0.5), limb as NonNullable<typeof limb>);
    expect(hip).toMatchObject({
      x: expect.closeTo(x, 9),
      y: expect.closeTo(y, 9),
      z: expect.closeTo(0.35, 9),
    });
  });

  test('put their feet beside the belly and apart from each other, even wide feet on a thin body', () => {
    const wideFeet = change(strider, (d) => {
      for (const foot of partsOf(d, 'foot')) Object.assign(foot, { length: 100, width: 400 });
    });
    for (const design of [strider, trundler, wideFeet]) {
      const trunk = trunkAt(design, 0, 0.5);
      for (const limb of limbsOf(design)) {
        const hip = hipOf(trunk, limb);
        const inner = besideHip(limb, hip).x - limb.foot.width / 2;
        const { radius } = trunk.along(limb.along);
        expect(inner).toBeGreaterThanOrEqual(radius - 1e-9);
      }
    }
  });

  test('put a wide foot no further out than right beside the body', () => {
    const wideFeet = change(strider, (d) => {
      for (const foot of partsOf(d, 'foot')) Object.assign(foot, { length: 100, width: 400 });
    });
    const [limb] = limbsOf(wideFeet) as [ReturnType<typeof limbsOf>[number]];
    const hip = hipOf(trunkAt(wideFeet, 0, 0.5), limb);
    expect(besideHip(limb, hip).x - 0.2).toBeCloseTo(hip.bulge, 9);
  });

  test('are not pushed out by a part of the body that is far from them', () => {
    const wideFront = change(evenBody({ along: 0, length: 200, around: 90 }), (d) => {
      for (const segment of d.spine.slice(-1)) segment.width = 400;
    });
    const [limb] = limbsOf(wideFront) as [ReturnType<typeof limbsOf>[number]];
    expect(hipOf(trunkAt(wideFront, 0, 0.3), limb).bulge).toBeLessThanOrEqual(0.1);
  });

  test('start less high or low on a flat body', () => {
    const flat = change(evenBody({ along: 50, length: 600, around: 120 }), (d) => {
      for (const segment of d.spine) segment.depth = 50;
    });
    const [limb] = limbsOf(flat) as [ReturnType<typeof limbsOf>[number]];
    expect(hipOf(trunkAt(flat, 0, 0.5), limb).y).toBeCloseTo(0.48, 9);
  });

  test('stand a little wider when they are long', () => {
    const thin = change(evenBody({ along: 50, length: 1500, around: 90 }), (d) => {
      for (const segment of d.spine) segment.width = 60;
      for (const leg of partsOf(d, 'leg')) leg.width = 30;
    });
    const [limb] = limbsOf(thin) as [ReturnType<typeof limbsOf>[number]];
    const hip = hipOf(trunkAt(thin, 0, 1.3), limb);
    // 4% of their length.
    expect(besideHip(limb, hip).x - hip.x).toBeCloseTo(0.06, 9);
  });

  test('reach 96% of their length, and further ahead the lower the hip is', () => {
    const [limb] = limbsOf(evenBody({ along: 50, length: 1000 })) as [
      ReturnType<typeof limbsOf>[number],
    ];
    const ankle = { x: 0, y: 0.2, z: 0 };
    const below = { x: 0, y: 0, z: 0 };
    expect(canReach(limb, { x: 0, y: 0.96, z: 0 }, below)).toBe(true);
    expect(canReach(limb, { x: 0, y: 0.961, z: 0 }, below)).toBe(false);
    // 576, 768 and 960 mm make a right angle.
    expect(roomAhead(limb, { x: 0, y: 0.776, z: 0 }, ankle)).toBeCloseTo(0.768, 9);
  });

  test('end in feet as long and wide as the player made them, and half as high as their shorter side', () => {
    for (const [length, width] of [
      [200, 100],
      [100, 200],
    ]) {
      const design = change(strider, (d) => {
        for (const foot of partsOf(d, 'foot')) Object.assign(foot, { length, width });
      });
      const [limb] = limbsOf(design) as [ReturnType<typeof limbsOf>[number]];
      expect(limb.foot).toMatchObject({ length: (length ?? 0) / 1000, width: (width ?? 0) / 1000 });
      expect(ankleHeight(limb)).toBe(0.025);
    }
  });

  test('go out to the side when they are too long for a low body', () => {
    const design = evenBody({ along: 50, length: 1000, around: 90 });
    const [limb] = limbsOf(design) as [ReturnType<typeof limbsOf>[number]];
    const hip = hipOf(trunkAt(design, 0, 0.3), limb);
    const ankle = besideHip(limb, hip);
    // Folded no further than to half its length.
    expect(Math.hypot(ankle.x - hip.x, ankle.y - hip.y)).toBeCloseTo(0.5, 9);
  });
});

describe('a body that can only just stand takes tiny steps', () => {
  /** The first of these strides that is not 0, and the last. */
  const firstAndLast = (designs: Design[]) => {
    const strides = designs.map((design) => strideMetres(design, tuning));
    return [strides.find((stride) => stride > 0), strides.at(-1)] as [number, number];
  };
  const steps = Array.from({ length: 501 }, (_, i) => i);

  test('when its legs can only just reach the ground', () => {
    const [first, last] = firstAndLast(
      steps.map((i) => {
        const length = 80 + i / 5;
        return evenBody({ along: 0, length }, { along: 100, length });
      }),
    );
    expect(first).toBeLessThan(last * 0.2);
  });

  test('when it can only just keep its balance', () => {
    const [first, last] = firstAndLast(steps.map((i) => evenBody({ along: i / 10, length: 250 })));
    expect(first).toBeLessThan(last * 0.2);
  });
});

test('a creature twice the size takes steps twice as long', () => {
  // Leg 25% along sits near the end of its balance, so its stride depends on how far each foot can go.
  for (const along of [15, 20, 25, 30, 50]) {
    const small = evenBody({ along, length: 400 });
    const big = change(small, (d) => {
      for (const piece of [...d.spine, ...d.parts] as { length?: number; width?: number }[]) {
        if (piece.length) piece.length *= 2;
        if (piece.width) piece.width *= 2;
      }
    });
    expect(strideMetres(big, tuning) / 2).toBeCloseTo(strideMetres(small, tuning), 1);
  }
});

describe('dragging one number in the creature builder', () => {
  const NAMES = ['length', 'width', 'depth', 'bend', 'along', 'around', 'knee'];
  /** Every number that shapes the back, the head, the tail, the legs and the feet. */
  const numbersOf = (design: Design) =>
    [...design.spine, ...design.parts].flatMap((piece, i) =>
      Object.keys(piece).flatMap((name) => (NAMES.includes(name) ? [{ i, name }] : [])),
    );
  /** What a design becomes as the number at this place in the list goes up by one, such as a leg 1 mm longer. */
  const drag = (design: Design, which: number) => {
    const numbers = numbersOf(design);
    const { i, name } = numbers[which % numbers.length] as { i: number; name: string };
    const to = (more: number) =>
      change(design, (d) => {
        const piece = [...d.spine, ...d.parts][i] as unknown as Record<string, number>;
        piece[name] = (piece[name] as number) + more;
      });
    return parseDesign(to(1)).ok ? to : undefined;
  };
  const TENTHS = Array.from({ length: 11 }, (_, i) => i / 10);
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
      const to = drag(design, which);
      if (!to) return;
      const changes = (points: number[]) => {
        const strides = points.map((more) => strideMetres(to(more), tuning) / longest(design));
        return strides.slice(1).map((stride, i) => Math.abs(stride - (strides[i] as number)));
      };
      const [whole = 0] = changes([0, 1]);
      // A steep slope gets less in smaller steps. A jump doesn't.
      expect(whole < 0.1 ? whole : Math.max(...changes(TENTHS))).toBeLessThan(0.1);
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
