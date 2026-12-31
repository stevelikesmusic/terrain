import { swimmingOf } from '@terrain/shared/biology/swimming.ts';
import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { change, partsOf, tuning, withoutParts } from '@terrain/shared/testing/bodies.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { PerspectiveCamera } from 'three/webgpu';
import { describe, expect, test } from 'vitest';
import { landings, onTheMove, type SeenBody, slides } from '../testing/on-the-move.ts';
import { capsules } from '../view/capsules.ts';
import { ownCreature } from './own-creature.ts';

const valley = theValley();
const waterAt = valley.surfaceAt;
const EAST = Math.PI / 2;
const withLegs = (length: number) =>
  change(starter, (d) => {
    for (const leg of partsOf(d, 'leg')) leg.length = length;
  });
const BODIES: [string, Design][] = [
  ['small', withLegs(320)],
  ['tall', withLegs(1000)],
  ['legless', withoutParts(starter, 'leg', 'foot')],
];
const inRiver = (design: Design, x: number) =>
  onTheMove(design, { groundAt: valley.groundAt, waterAt, from: { x, z: 0, heading: EAST } });

describe.each(BODIES)('a %s creature', (_, design) => {
  const { draughtMetres } = swimmingOf(design, tuning);

  test('floats at the surface of the river, its back half out of the water', () => {
    const seen = inRiver(design, 38).go(2).at(-1) as SeenBody;
    const highest = Math.max(...seen.back.map(({ y }) => y));
    // The river is at 0.
    expect(highest).toBeGreaterThan(-0.1);
    expect(highest).toBeLessThan(0.4);
    for (const { x, z, up } of seen.feet)
      expect(valley.groundAt(x, z).height + up).toBeCloseTo(-draughtMetres, 1);
  });

  test.each([
    ['walking', false, 34],
    ['running', true, 22],
  ])('goes into the river and out again %s without a jump', (_how, run, seconds) => {
    const body = inRiver(design, 10);
    const seen = body.go(seconds, EAST, run);
    expect((seen.at(-1) as SeenBody).head.x).toBeGreaterThan(65);
    const land = run ? body.pace.runMetresPerSecond : body.pace.walkMetresPerSecond;
    for (const [i, { back }] of seen.slice(1).entries())
      back.forEach((joint, n) => {
        const before = (seen[i] as SeenBody).back[n] as typeof joint;
        // A running back goes up and down too.
        expect(Math.abs(joint.y - before.y)).toBeLessThan(land / 60 + 0.02);
      });
  });
});

test('while it swims, its legs hang still under it instead of running', () => {
  const body = inRiver(starter, 34);
  body.go(1.5, EAST, true);
  const seen = body.go(2, EAST, true);
  const fromBody = ({ feet, back }: SeenBody) =>
    feet.map(({ x, z }) => [x - (back[0]?.x ?? 0), z - (back[0]?.z ?? 0)]);
  const first = fromBody(seen[0] as SeenBody);
  for (const now of seen)
    fromBody(now).forEach(([x = 0, z = 0], n) => {
      const [wasX = 0, wasZ = 0] = first[n] ?? [];
      expect(Math.hypot(x - wasX, z - wasZ)).toBeLessThan(0.05);
    });
});

test('wading, it walks on the ground, and its feet stay where they are put', () => {
  const seen = inRiver(withLegs(1000), 24).go(0.9, EAST);
  const last = seen.at(-1) as SeenBody;
  expect(valley.waterAt(last.head.x, last.head.z)?.depth ?? 0).toBeGreaterThan(0.3);
  // Every foot comes down on the bed, and none slides there.
  for (const foot of landings(seen)) expect(foot.length).toBeGreaterThan(0);
  expect(Math.max(...slides(seen))).toBeLessThan(0.01);
});

test('your own creature is drawn at the surface, and so is what trees and the camera go by', () => {
  const made = ownCreature(capsules(valley.groundAt), valley.groundAt, { waterAt }, () => ({
    settle() {},
    forget() {},
  }));
  void made.setup?.({ quality: 'low' } as Parameters<NonNullable<typeof made.setup>>[0]);
  made.become?.(starter);
  made.show({ x: 45, z: 150, heading: 0 }, new Map());
  made.update?.({
    seconds: 1 / 60,
    camera: new PerspectiveCamera(),
    quality: 'low',
    serverSeconds: 0,
  });
  const { draughtMetres } = swimmingOf(starter, tuning);
  expect(made.yours.position.y).toBeCloseTo(-draughtMetres, 5);
  expect(made.inPicture?.()).toHaveLength(1);
});

test('a friend floats too, as high as the first creature would', () => {
  const shapes = capsules(valley.groundAt, waterAt);
  shapes.show(undefined, new Map([[2, { x: 45, z: 150, heading: 0 }]]));
  const { draughtMetres } = swimmingOf(starter, tuning);
  expect(shapes.object.children.at(-1)?.position.y).toBeCloseTo(-draughtMetres, 5);
});
