import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { describe, expect, test } from 'vitest';
import { Living } from './living.ts';

/** The first creature, made this much larger or smaller all over. */
function sized(by: number): Design {
  const design = structuredClone(starter);
  for (const piece of design.spine) {
    piece.length *= by;
    piece.width *= by;
    piece.depth *= by;
  }
  for (const part of design.parts) {
    part.length *= by;
    part.width *= by;
  }
  return design;
}

/** Minutes until a full creature is first warned, walking half of the time. */
function minutesUntilWarned(design: Design, of: 'food' | 'water'): number {
  const living = new Living(tuning, () => 0);
  living.join(1, design);
  let seconds = 0;
  let x = 0;
  for (; !living.seen(1)[of]?.low && seconds < 3600; seconds++) {
    if (Math.floor(seconds / 10) % 2 === 0) x = x ? 0 : 0.1;
    living.tick(1, () => ({ place: { x, z: 0, heading: 0 }, confirmed: 0 }));
  }
  return seconds / 60;
}

/** About a tenth of the weight of the first creature, and about as small as a baby will be. */
const small = sized(0.45);

describe.each(['food', 'water'] as const)('a small creature and its %s', (need) => {
  test('is not warned before about five minutes', () => {
    expect(minutesUntilWarned(small, need)).toBeGreaterThan(4.8);
  });

  test('still has to see to it sooner than a large one', () => {
    expect(minutesUntilWarned(small, need)).toBeLessThan(minutesUntilWarned(sized(1.6), need));
  });
});
