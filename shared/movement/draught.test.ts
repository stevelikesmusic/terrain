import { describe, expect, test } from 'vitest';
import type { Design } from '../design/format.ts';
import { starter } from '../design/starter.ts';
import { change, partsOf, tuning, withoutParts } from '../testing/bodies.ts';
import { draughtOf } from './draught.ts';
import { stanceOf } from './stance.ts';
import { trunkAt } from './trunk.ts';

/** Seven pieces of back as thick as each other, and higher than wide. */
const even = (design: Design) =>
  change(design, (d) => {
    for (const piece of d.spine) Object.assign(piece, { width: 200, depth: 140, bend: 0 });
  });
const legless = even(withoutParts(starter, 'leg', 'foot'));
const draught = (design: Design, underShare = 0.7) =>
  draughtOf(design, { swimming: { underShare } });

test('a body that lies on its belly floats once this share of its thickness is under water', () => {
  // 0.2 m wide and 1.4 times as high.
  expect(draught(legless)).toBeCloseTo(0.7 * 0.28, 10);
  expect(draught(legless, 0.5)).toBeCloseTo(0.5 * 0.28, 10);
});

describe('on legs', () => {
  test('longer ones need so much deeper water', () => {
    const legs = (length: number) =>
      change(starter, (d) => {
        for (const leg of partsOf(d, 'leg')) leg.length = length;
      });
    const deeper = draughtOf(legs(800), tuning) - draughtOf(legs(420), tuning);
    expect(deeper).toBeGreaterThan(0.25);
    expect(deeper).toBeLessThan(0.38);
  });

  test('a back that slants floats by its middle', () => {
    const slanting = even(
      change(starter, (d) => {
        for (const leg of partsOf(d, 'leg')) if (leg.along > 50) leg.length = 700;
      }),
    );
    const stance = stanceOf(slanting);
    if (stance.carriedBy !== 'legs') throw new Error('It should stand');
    const [pose] = stance.poses;
    expect(Math.abs(pose?.tilt ?? 0)).toBeGreaterThan(0.1);
    const { volumes } = trunkAt(slanting, pose?.tilt ?? 0, pose?.height ?? 0);
    const joints = volumes.filter(({ of }) => of === 'trunk');
    const [rump, neck] = [joints[0]?.from.y ?? 0, joints.at(-1)?.to.y ?? 0];
    // Half of it is above the middle of the back, and the water reaches 0.7 of the way up.
    expect(draught(slanting)).toBeCloseTo((rump + neck) / 2 + 0.2 * 0.28, 2);
  });
});
