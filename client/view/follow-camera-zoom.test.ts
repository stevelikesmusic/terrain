import { starter } from '@terrain/shared/design/starter.ts';
import { change, partsOf } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider, trundler } from '@terrain/shared/testing/examples.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, test } from 'vitest';
import { boundsOf } from '../creature/bounds.ts';
import { quickStanding } from '../creature/standing.ts';
import { FollowCamera } from './follow-camera.ts';

const noLook = { right: 0, up: 0 };
const flat = () => ({ height: 0 });
const here = { x: 0, z: 0, heading: 0 };
const tall = change(starter, (d) => {
  for (const leg of partsOf(d, 'leg')) leg.length = 1000;
});
const BODIES = { starter, strider, trundler, ribbon, tall };

/** Lets a second pass, which is enough for the camera to get where it is going. */
const settle = (camera: FollowCamera) => {
  for (let i = 0; i < 60; i++) camera.turn(1 / 60, noLook, undefined);
};
/** A camera behind this body, after the player zoomed by this much. */
function zoomed(design: typeof starter, times: number) {
  const { volumes } = quickStanding(design);
  const { back, front, top } = boundsOf(volumes);
  const camera = new FollowCamera();
  camera.fit({ long: front - back, high: top, reach: Math.max(front, -back) });
  camera.closer(times);
  settle(camera);
  return { camera, volumes };
}
const awayFrom = (camera: FollowCamera) => {
  const { from, at } = camera.behind(here, flat);
  return Math.hypot(from.x - at.x, from.y - at.y, from.z - at.z);
};

describe.each(Object.entries(BODIES))('behind %s', (_, design) => {
  test('zooming goes much closer and much farther, and stops there', () => {
    const [near, usual, far] = [100, 1, 0.01].map((times) =>
      awayFrom(zoomed(design, times).camera),
    ) as [number, number, number];
    expect(near).toBeLessThan(usual * 0.75);
    expect(far).toBeGreaterThan(usual * 1.5);
    // Any farther, and the creature is a dot.
    expect(far).toBeLessThan(usual * 2.5);
  });

  test('at its closest, the eye is outside the body from every side', () => {
    const { camera, volumes } = zoomed(design, 100);
    for (const up of [100, 0, -100])
      for (let side = 0; side < 16; side++) {
        camera.turn(0, { right: Math.PI / 8, up: up / 16 }, undefined);
        const { from } = camera.behind(here, flat);
        for (const { from: a, to: b, fromRadius, toRadius } of volumes)
          for (const share of [0, 0.25, 0.5, 0.75, 1]) {
            const [x, y, z] = (['x', 'y', 'z'] as const).map(
              (axis) => a[axis] + (b[axis] - a[axis]) * share - from[axis],
            ) as [number, number, number];
            // What is nearer to the eye than 0.1 m is cut off.
            const skin = Math.hypot(x, y, z) - (fromRadius + (toRadius - fromRadius) * share);
            expect(skin).toBeGreaterThan(0.2);
          }
      }
  });
});

test('zooming in and out again by as much ends where it began', () => {
  const usual = awayFrom(zoomed(starter, 1).camera);
  const { camera } = zoomed(starter, 1.4);
  camera.closer(1 / 1.4);
  settle(camera);
  expect(awayFrom(camera)).toBeCloseTo(usual, 2);
});

test('past the end, going back works at once', () => {
  const { camera } = zoomed(starter, 100);
  const nearest = awayFrom(camera);
  camera.closer(1 / 1.4);
  settle(camera);
  expect(awayFrom(camera)).toBeCloseTo(nearest * 1.4, 1);
});

test.each([1 / 60, 1 / 15])(
  'a step glides there instead of jumping, with frames of %f s',
  (frame) => {
    const { camera } = zoomed(starter, 1);
    const before = awayFrom(camera);
    camera.closer(1.4);
    const seen = [before];
    for (let left = 0.5; left > 0; left -= frame) {
      camera.turn(frame, noLook, undefined);
      seen.push(awayFrom(camera));
    }
    expect(seen[1]).toBeGreaterThan(before / 1.4 + 0.3);
    for (const [i, away] of seen.entries()) expect(away).toBeLessThanOrEqual(seen[i - 1] ?? before);
    expect(seen.at(-1)).toBeCloseTo(before / 1.4, 1);
  },
);

test('farther away, it looks down on the creature more, over what grows in between', () => {
  const steepness = (times: number) => {
    const { from, at } = zoomed(starter, times).camera.behind(here, flat);
    return Math.atan2(from.y - at.y, Math.hypot(from.x - at.x, from.z - at.z));
  };
  expect(steepness(0.01)).toBeGreaterThan(steepness(1) + 0.1);
  expect(steepness(0.8)).toBeGreaterThan(steepness(1));
  expect(steepness(100)).toBeCloseTo(steepness(1));
});

test.each([
  ['the first creature', starter],
  ['a legless one', ribbon],
])('all the way out, no slope of the valley hides the middle of %s', (_, design) => {
  const valley = theValley();
  const { camera, volumes } = zoomed(design, 0.01);
  const middle = boundsOf(volumes).top / 2;
  for (let x = -230; x <= 230; x += 11)
    for (let z = -230; z <= 230; z += 11)
      for (let side = 0; side < 8; side++) {
        camera.turn(0, { right: Math.PI / 4, up: 0 }, undefined);
        const { from } = camera.behind({ x, z, heading: 0 }, valley.groundAt);
        const y = valley.groundAt(x, z).height + middle;
        for (let share = 0; share <= 1; share += 0.02) {
          const ground = valley.groundAt(x + (from.x - x) * share, z + (from.z - z) * share).height;
          expect(y + (from.y - y) * share).toBeGreaterThan(ground - 0.02);
        }
      }
});

test.each([
  ['closest', 100],
  ['farthest', 0.01],
])('crossing the river at the %s, the picture is never half wet', (_, times) => {
  const valley = theValley();
  const level = (x: number, z: number) => valley.waterAt(x, z)?.level;
  const { camera } = zoomed(starter, times);
  camera.turn(0, { right: -Math.PI / 2, up: 0 }, undefined);
  let wet = 0;
  for (let x = 10; x < 85; x += 0.05) {
    const { from } = camera.behind({ x, z: 0, heading: 0 }, valley.groundAt, level);
    const surface = level(from.x, from.z);
    if (surface === undefined) continue;
    wet++;
    expect(Math.abs(from.y - surface)).toBeGreaterThan(0.2 - 1e-6);
  }
  expect(wet).toBeGreaterThan(20);
});
