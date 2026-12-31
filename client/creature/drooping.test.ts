import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { ribbon, strider } from '@terrain/shared/testing/examples.ts';
import { describe, expect, test } from 'vitest';
import type { Mind } from './mind.ts';
import { quickStanding } from './standing.ts';
import { Stroll } from './strolling.ts';

const FRAME = 1 / 60;
const flat = () => ({ height: 0 });

/** A creature that stands still. `after` gives how high its nose and the tip of its tail are once it has had time. */
function creature(design: Design) {
  const stroll = new Stroll(quickStanding(design), { random: () => 0.5 });
  const after = (mind: Mind, seconds = 4) => {
    for (let i = 0; i < seconds / FRAME; i++)
      stroll.go(FRAME, { x: 0, z: 0, heading: 0 }, flat, mind);
    const head = stroll.volumes.find(({ of }) => of === 'head');
    const tail = stroll.volumes.findLast(({ of }) => of === 'tail');
    return { nose: head?.to.y ?? Number.NaN, tip: tail?.to.y };
  };
  return { after };
}

describe.each([
  ['the first creature', starter],
  ['one on two legs', strider],
])('%s, when it is worn out', (_, design) => {
  test('hangs its head, well clear of the ground, and lifts it again when it is better', () => {
    const { after } = creature(design);
    const fine = after({});
    const worn = after({ droops: true });
    expect(worn.nose).toBeLessThan(fine.nose - 0.05);
    expect(worn.nose).toBeGreaterThan(after({ eats: true }).nose + 0.05);
    expect(after({}).nose).toBeGreaterThan(worn.nose + 0.05);
  });
});

test('a worn out creature lets its tail hang', () => {
  const { after } = creature(strider);
  const fine = after({}).tip as number;
  expect(after({ droops: true }).tip).toBeLessThan(fine - 0.05);
});

test('a creature without legs hangs its head too', () => {
  const { after } = creature(ribbon);
  const fine = after({});
  expect(after({ droops: true }).nose).toBeLessThan(fine.nose - 0.01);
});
