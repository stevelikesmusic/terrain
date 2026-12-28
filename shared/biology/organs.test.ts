import { describe, expect, test } from 'vitest';
import type { Design, Organs } from '../design/format.ts';
import { change } from '../testing/bodies.ts';
import { strider } from '../testing/examples.ts';
import { chestRoom, type OrgansTuning, workingOrgans } from './organs.ts';

const tuning: OrgansTuning = { organs: { chestRoom: 200 } };

/** A chest of ordinary depth, with these organs in it. */
const with_ = (organs: Partial<Organs>, depth = 100): Design =>
  change(strider, (d) => {
    Object.assign(d.organs, { heart: 50, lungs: 50, gills: 0, stomach: 50, ...organs });
    for (const segment of d.spine) segment.depth = depth;
  });

describe('room in the chest', () => {
  test('a deeper chest holds more', () => {
    expect(chestRoom(with_({}), tuning)).toBeCloseTo(200, 5);
    expect(chestRoom(with_({}, 150), tuning)).toBeCloseTo(300, 5);
  });

  test('organs that fit work at their full size', () => {
    const design = with_({ gills: 50 });
    expect(workingOrgans(design, tuning)).toEqual(design.organs);
  });

  test('when they do not all fit, each one in the chest works as if smaller, and not the brain', () => {
    const design = with_({ heart: 100, lungs: 100, gills: 100, stomach: 100 });
    const { heart, lungs, gills, stomach, brain, diet } = workingOrgans(design, tuning);
    for (const size of [heart, lungs, gills, stomach]) expect(size).toBeCloseTo(50, 5);
    expect([brain, diet]).toEqual([design.organs.brain, design.organs.diet]);
  });

  test('so big lungs cost room that the stomach would have had', () => {
    const stomachWith = (lungs: number) =>
      workingOrgans(with_({ heart: 100, lungs, stomach: 100 }), tuning).stomach;
    expect(stomachWith(100)).toBeLessThan(stomachWith(0));
  });
});
