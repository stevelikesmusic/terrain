import { ageAt } from '@terrain/shared/biology/age.ts';
import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { change, partsOf, tuning } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider, trundler } from '@terrain/shared/testing/examples.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, test } from 'vitest';
import { landings, onTheMove, type SeenBody, slides } from '../testing/on-the-move.ts';

const valley = theValley();
const EAST = Math.PI / 2;
const FRAME = 1 / 60;
const grownAt = tuning.age.babyMinutes + tuning.age.youngMinutes;
const AGES = {
  'a baby': ageAt(0, 0, tuning),
  'half grown': ageAt(grownAt / 2, 0, tuning),
  'an elder': ageAt(grownAt * 5, 1, tuning),
};
const baby = AGES['a baby'];
const tall = change(starter, (d) => {
  for (const leg of partsOf(d, 'leg')) leg.length = 950;
});
/** Its belly is close to the ground, so its legs have hardly any length to spare. */
const round = change(starter, (d) => {
  for (const segment of d.spine.slice(0, 6)) Object.assign(segment, { width: 640, length: 125 });
  for (const leg of partsOf(d, 'leg')) leg.length = 330;
});
const shortLegged = change(starter, (d) => {
  for (const leg of partsOf(d, 'leg')) leg.length = 250;
});
const wide = change(starter, (d) => {
  for (const segment of d.spine) segment.width = Math.round(segment.width * 1.25);
  for (const leg of partsOf(d, 'leg')) leg.length = 300;
});
const LOW: [string, Design][] = [
  ['a round one', round],
  ['one with short legs', shortLegged],
  ['a wide one with short legs', wide],
];
const LEGGED: [string, Design][] = [
  ['the first creature', starter],
  ['one with two legs', strider],
  ['one with six legs', trundler],
  ['a tall one', tall],
  ...LOW,
];
const ALL: [string, Design][] = [...LEGGED, ['one without legs', ribbon]];

/** The furthest that a point of the body moves from one frame to the next, in metres. */
const furthest = (seen: SeenBody[], of: (body: SeenBody) => SeenBody['head']) =>
  Math.max(...seen.slice(1).map((now, i) => of(now).distanceTo(of(seen[i] as SeenBody))));
/** How often a foot comes down in a second. */
const stepsEach = (seen: SeenBody[]) => {
  const all = landings(seen).flat().length;
  return all / (seen[0] as SeenBody).feet.length / (seen.length * FRAME);
};

describe.each(Object.entries(AGES))('as %s', (_, age) => {
  describe.each(LEGGED)('%s', (_, design) => {
    test.each([
      ['walks', false],
      ['runs', true],
    ])('%s on feet that stay where they are put, and off its belly', (_, run) => {
      const body = onTheMove(design, { age });
      body.go(1.5, 0, run);
      const seen = body.go(3, 0, run);
      const grown = onTheMove(design);
      grown.go(1.5, 0, run);
      // Grown ones with a low belly brush the ground with it too.
      const lowest = Math.min(0, ...grown.go(3, 0, run).map(({ clear }) => clear));
      expect(Math.max(...slides(seen))).toBeLessThan(0.005);
      expect(stepsEach(seen)).toBeGreaterThan(0.5);
      for (const { feet, clear } of seen) {
        expect(clear).toBeGreaterThan(lowest - 0.001);
        for (const { up } of feet) expect(up).toBeGreaterThan(-0.005);
      }
    });
  });

  test.each(ALL)('%s goes into the river, swims and comes out without a jerk', (_, design) => {
    const body = onTheMove(design, {
      groundAt: valley.groundAt,
      waterAt: valley.surfaceAt,
      from: { x: 20, z: 0, heading: EAST },
      age,
    });
    const speed = Math.max(body.pace.runMetresPerSecond, 1);
    const seen = body.go(70 / speed + 25, EAST, true);
    expect((seen.at(-1) as SeenBody).head.x).toBeGreaterThan(65);
    expect(furthest(seen, ({ head }) => head)).toBeLessThan(3 * speed * FRAME);
    // Its head stays out of the water, as that of a grown one does: the middle of it dips 6 cm at most.
    for (const { head } of seen)
      if (valley.waterAt(head.x, head.z)) expect(head.y).toBeGreaterThan(-0.06);
  });
});

test.each(LEGGED)('a baby takes quicker steps than its grown self: %s', (_, design) => {
  const steps = [baby, undefined].map((age) => {
    const body = onTheMove(design, age ? { age } : {});
    body.go(1.5, 0);
    return stepsEach(body.go(8, 0));
  }) as [number, number];
  expect(steps[0]).toBeGreaterThan(steps[1] * 1.2);
});
