import { describe, expect, test } from 'vitest';
import type { Design } from '../design/format.ts';
import { starter } from '../design/starter.ts';
import { change, partsOf, tuning, withoutParts } from '../testing/bodies.ts';
import { type BodySize, sizeOf } from './body-size.ts';
import { roomOf } from './room.ts';

describe('the ground that a body takes up', () => {
  const ground = (design: Design) => sizeOf(design, tuning.trunks);
  const long = ({ behind, ahead }: BodySize) => behind + ahead;

  test('goes from its rump to the end of its snout, and as far to each side as it needs between trees', () => {
    const { behind, ahead, room } = ground(starter);
    expect(room).toBe(roomOf(starter, tuning.trunks));
    // Measured on a drawing of it: 0.55 m behind its weight, and 0.70 m ahead of it.
    expect(behind + room).toBeCloseTo(0.541, 2);
    expect(ahead + room).toBeCloseTo(0.703, 2);
  });

  test('leaves out its tail, which only moves its weight back', () => {
    const tail = change(starter, (copy) => {
      for (const one of partsOf(copy, 'tail')) one.length = 1500;
    });
    expect(long(ground(tail))).toBeCloseTo(long(ground(starter)), 9);
    expect(ground(tail).behind).toBeLessThan(ground(starter).behind - 0.01);
  });

  test('is shorter for one that stands with its front held high than for the same one lying down', () => {
    const upright = change(starter, (copy) => {
      const [rear, front] = partsOf(copy, 'leg');
      if (rear && front) [rear.length, front.length] = [400, 900];
    });
    const lying = withoutParts(upright, 'leg', 'foot');
    const whole = (design: Design) => long(ground(design)) + 2 * ground(design).room;
    expect(whole(upright)).toBeLessThan(whole(lying) - 0.02);
  });
});
