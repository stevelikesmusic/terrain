import { describe, expect, test } from 'vitest';
import { change, partsOf, tuning, withoutParts } from '../testing/bodies.ts';
import { ribbon, strider, trundler } from '../testing/examples.ts';
import { type LegsTuning, legCount, tallness } from './legs.ts';

const simple: LegsTuning = { legs: { tallFrom: 0.5, tallBurn: 0 } };
const long = strider.spine.reduce((sum, segment) => sum + segment.length, 0);
/** The strider with every leg this share of its body's length. */
const legged = (share: number) =>
  change(strider, (d) => {
    for (const leg of partsOf(d, 'leg')) leg.length = share * long;
  });

describe('legs', () => {
  test('a mirrored leg is two', () => {
    expect([strider, trundler, ribbon].map(legCount)).toEqual([2, 6, 0]);
  });

  test('are too tall by how far their average passes what suits the body', () => {
    expect(tallness(legged(0.75), simple)).toBeCloseTo(0.25, 5);
    expect(tallness(legged(0.5), simple)).toBe(0);
    expect(tallness(legged(0.2), simple)).toBe(0);
    expect(tallness(withoutParts(strider, 'leg'), simple)).toBe(0);
  });

  test('one tall pair and one short pair are judged by their average', () => {
    const mixed = change(legged(1), (d) => {
      const [leg] = partsOf(d, 'leg');
      if (leg) d.parts.push({ ...leg, id: 201, along: 70, length: 0.4 * long });
    });
    expect(tallness(mixed, simple)).toBeCloseTo(0.2, 5);
  });

  test('the strider was not born too tall', () => {
    expect(tallness(strider, tuning)).toBe(0);
  });
});
