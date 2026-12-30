import { starter } from '@terrain/shared/design/starter.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { withoutParts } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider } from '@terrain/shared/testing/examples.ts';
import { randomDesign } from '@terrain/shared/testing/random-designs.ts';
import { randomRuns } from '@terrain/shared/testing/random-runs.ts';
import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { atEase } from './at-ease.ts';
import { quickStanding } from './standing.ts';
import { Stroll } from './strolling.ts';

const legless = withoutParts(starter, 'leg', 'foot');
const lowest = ({ to, toRadius, tall }: Volume) => to.y - toRadius * tall;

test.each([
  ['a long one', ribbon],
  ['a round one', legless],
])('a body without legs lies on the ground from its thickest part to its tail: %s', (_, design) => {
  const lying = atEase(quickStanding(design));
  const back = lying.filter(({ of }) => of === 'trunk');
  const thickest = back.reduce((a, b) => (b.toRadius > a.toRadius ? b : a));
  const tip = lying.filter(({ of }) => of === 'tail').at(-1) as Volume;
  expect(Math.abs(lowest(thickest))).toBeLessThan(0.03);
  expect(Math.abs(lowest(tip))).toBeLessThan(0.03);
});

test('it lies as it does in the valley', () => {
  const stroll = new Stroll(quickStanding(legless), { random: () => 0.5 });
  stroll.go(0, { x: 0, z: 0, heading: 0 }, () => ({ height: 0 }));
  const heights = (volumes: Volume[]) => volumes.map(({ to }) => expect.closeTo(to.y, 6));
  expect(atEase(quickStanding(legless)).map(({ to }) => to.y)).toEqual(heights(stroll.volumes));
});

test('its rump stays where it was, so that it does not jump when its last legs go', () => {
  for (const design of [ribbon, legless]) {
    const standing = quickStanding(design);
    const rump = (volumes: Volume[]) => volumes.find(({ of }) => of === 'trunk')?.from.z ?? 9;
    expect(Math.abs(rump(atEase(standing)) - rump(standing.volumes))).toBeLessThan(0.08);
  }
});

test('a body that stands on its legs stays as it stands', () => {
  for (const design of [starter, strider])
    expect(atEase(quickStanding(design))).toEqual(quickStanding(design).volumes);
});

test('it keeps all its pieces and their sizes, so that it can be pulled as before', async () => {
  const isWhole = (design: Parameters<typeof quickStanding>[0]) => {
    const standing = quickStanding(design);
    const sizes = (volumes: Volume[]) =>
      volumes.map(({ of, limb, fromRadius, toRadius }) => ({ of, limb, fromRadius, toRadius }));
    const lying = atEase(standing);
    const order = (list: ReturnType<typeof sizes>) => list.map((one) => JSON.stringify(one)).sort();
    expect(order(sizes(lying))).toEqual(order(sizes(standing.volumes)));
    for (const { from, to } of lying)
      for (const { x, y, z } of [from, to]) expect([x, y, z].every(Number.isFinite)).toBe(true);
  };
  await fc.assert(fc.property(randomDesign, isWhole), randomRuns(100));
});
