import { describe, expect, test } from 'vitest';
import { outOfTrunk, roundTrunk } from './around-trunks.ts';

const trunk = { x: 3, z: -2, keep: 1 };
const MARGIN = 0.5;
const COMPASS = [0, 1, 2, 3, 4, 5, 6, 7].map((eighth) => (eighth * Math.PI) / 4);

/** Walking at the trunk from this side of it, this far short of touching, pushing this much to one side of it. */
function approach(from: number, gap: number, lean = 0) {
  const far = trunk.keep + gap;
  const place = {
    x: trunk.x - Math.sin(from) * far,
    z: trunk.z - Math.cos(from) * far,
    heading: from,
  };
  const way = { x: Math.sin(from + lean), z: Math.cos(from + lean) };
  const to = roundTrunk(place, way, trunk, MARGIN);
  const turn = Math.atan2(to.x, to.z) - from;
  return { turn: Math.atan2(Math.sin(turn), Math.cos(turn)), length: Math.hypot(to.x, to.z) };
}

describe.each(COMPASS)('walking at a trunk in the direction %s', (from) => {
  test.each([
    [MARGIN, 0],
    [MARGIN * 2, 0],
    [MARGIN / 2, Math.PI / 4],
    [0, Math.PI / 2],
  ])('%s m short of it turns aside by %s, at full speed', (gap, turn) => {
    const { turn: turned, length } = approach(from, gap);
    expect(Math.abs(turned)).toBeCloseTo(turn, 6);
    expect(length).toBeCloseTo(1, 9);
  });

  test('goes round on the side that the push leans to', () => {
    // A heading grows from +z towards +x, so a push leaning that way goes on round that way.
    expect(approach(from, 0, 0.1).turn).toBeGreaterThan(1);
    expect(approach(from, 0, -0.1).turn).toBeLessThan(-1);
  });

  test('turns less when it only brushes past', () => {
    const slant = 1.4;
    const { turn } = approach(from, 0, slant);
    // Pointed a little at the trunk, it turns a part of the way towards going along it.
    expect(turn).toBeGreaterThan(slant);
    expect(turn).toBeLessThan(Math.PI / 2);
  });

  test('is not turned when it walks away', () => {
    expect(Math.abs(approach(from, 0.1, Math.PI).turn)).toBeCloseTo(Math.PI, 6);
  });
});

test('walking dead straight at a trunk goes round the same side on every device', () => {
  expect(approach(0, 0).turn).toBeCloseTo(Math.PI / 2, 9);
});

describe('a creature that stands in a trunk', () => {
  const at = (x: number, z: number, heading = 0) => ({ x, z, heading });

  test.each(COMPASS)('comes straight out of it, the way %s from its middle', (from) => {
    const [east, south] = [Math.sin(from), Math.cos(from)];
    const out = outOfTrunk(at(trunk.x + 0.4 * east, trunk.z + 0.4 * south, 2), trunk, 100);
    expect(out.x).toBeCloseTo(trunk.x + east, 9);
    expect(out.z).toBeCloseTo(trunk.z + south, 9);
    expect(out.heading).toBe(2);
  });

  test.each(COMPASS)('comes out behind itself from the very middle, facing %s', (heading) => {
    const out = outOfTrunk(at(trunk.x, trunk.z, heading), trunk, 100);
    expect(out.x).toBeCloseTo(trunk.x - Math.sin(heading), 9);
    expect(out.z).toBeCloseTo(trunk.z - Math.cos(heading), 9);
  });

  test('is left where it is when it only stands near one, also right at the edge', () => {
    for (const place of [at(5, 0), at(-5, 1), at(1, 5), at(1, -5)])
      expect(outOfTrunk(place, trunk, 5)).toEqual(place);
  });

  // Trunks half a metre inside each edge of a valley that ends 10 m from its middle.
  describe.each([
    ['east', 'x', 'z', 1],
    ['west', 'x', 'z', -1],
    ['south', 'z', 'x', 1],
    ['north', 'z', 'x', -1],
  ] as const)('beside the %s edge', (_, across, along, sign) => {
    const by = { x: 0, z: 0, keep: 1, [across]: sign * 9.5 };

    test.each([1, -1])(
      'goes round the trunk along the edge, on the side it was on (%s)',
      (side) => {
        const place = { ...at(0, 0), [across]: sign * 9.9, [along]: side * 0.2 };
        const out = outOfTrunk(place, by, 10);
        expect(out[across]).toBeCloseTo(sign * 10, 9);
        expect(out[along]).toBeCloseTo(side * Math.sqrt(0.75), 9);
      },
    );
  });
});

test('a creature that asks for no way at all gets none, and not one that is no number', () => {
  const place = { x: trunk.x, z: trunk.z - 1, heading: 0 };
  expect(roundTrunk(place, { x: 0, z: 0 }, trunk, MARGIN)).toEqual({ x: 0, z: 0 });
});

test.each([
  ['east', 11, 0],
  ['west', -11, 0],
  ['south', 0, 11],
  ['north', 0, -11],
])('a place beyond the %s edge, clear of a trunk, still leads to a real place', (_, x, z) => {
  // The trunk reaches less far than the edge is from it.
  const out = outOfTrunk({ x, z, heading: 0 }, { x: x * 0.8, z: z * 0.8, keep: 1 }, 10);
  expect(Number.isFinite(out.x) && Number.isFinite(out.z)).toBe(true);
});
