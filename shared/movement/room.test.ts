import { describe, expect, it } from 'vitest';
import { starter } from '../design/starter.ts';
import { change, partsOf, tuning, withoutParts } from '../testing/bodies.ts';
import { roomOf } from './room.ts';

const { leastRoomMetres, mostRoomMetres } = tuning.trunks;
const room = (design = starter) => roomOf(design, tuning.trunks);
const widened = (by: number, design = starter) =>
  change(design, ({ spine }) => {
    for (const segment of spine) segment.width = Math.round(segment.width * by);
  });

describe('how much room a body needs between the trees', () => {
  it('is more for a wide body than for a thin one', () => {
    const legless = withoutParts(starter, 'leg', 'foot', 'claws');
    expect(room(widened(1.5, legless))).toBeGreaterThan(room(legless));
  });

  it('is at least as much as half the width of its back', () => {
    const half = Math.max(...starter.spine.map(({ width }) => width)) / 2000;
    expect(room()).toBeGreaterThanOrEqual(Math.max(leastRoomMetres, half));
  });

  it('reaches to the outside of the feet of the first creature, 38 cm from its middle', () => {
    expect(room()).toBeCloseTo(0.38, 2);
  });

  it('counts feet that stand out beside the body', () => {
    const bigFeet = change(starter, (design) => {
      for (const foot of partsOf(design, 'foot')) foot.width = 400;
    });
    expect(room(bigFeet)).toBeGreaterThan(room());
  });

  it('stays within the limits for the tiniest and the hugest body', () => {
    const tiny = change(withoutParts(starter, 'leg', 'foot', 'claws'), ({ spine }) => {
      for (const segment of spine) segment.width = 60;
    });
    const huge = change(starter, ({ spine }) => {
      for (const segment of spine) segment.width = 900;
    });
    expect(room(tiny)).toBe(leastRoomMetres);
    expect(room(huge)).toBeLessThanOrEqual(mostRoomMetres);
  });
});
