import { describe, expect, test } from 'vitest';
import { starter } from '../design/starter.ts';
import { change, tuning, withoutParts } from '../testing/bodies.ts';
import { strider } from '../testing/examples.ts';
import { sizeOf } from './body-size.ts';
import { mouthAhead } from './mouth-ahead.ts';

describe('how far ahead of its middle a mouth is', () => {
  test.each([
    ['the first creature', starter],
    ['one on two legs, which stands tipped up', strider],
    ['one without legs', withoutParts(starter, 'leg', 'foot')],
  ])('%s: at the front of its body', (_, design) => {
    const { ahead, room } = sizeOf(design, tuning.trunks);
    expect(mouthAhead(design)).toBeLessThanOrEqual(ahead + room);
    expect(mouthAhead(design)).toBeGreaterThan(ahead + room - 0.15);
  });

  test('as far as it is when it stands tipped, for one on two legs', () => {
    expect(mouthAhead(strider)).toBeCloseTo(0.537, 3);
  });

  test('not as far for one that stands tipped, as with fore legs half as long as the others', () => {
    let legs = 0;
    const tipped = change(starter, ({ parts }) => {
      for (const part of parts) if (part.type === 'leg' && legs++ === 0) part.length /= 2;
    });
    expect(mouthAhead(tipped)).toBeLessThan(mouthAhead(starter) - 0.05);
  });

  test('further with a longer head', () => {
    const long = change(starter, ({ parts }) => {
      for (const part of parts) if (part.type === 'head') part.length += 200;
    });
    expect(mouthAhead(long)).toBeGreaterThan(mouthAhead(starter) + 0.08);
  });
});
