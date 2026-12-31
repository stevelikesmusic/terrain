import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { withoutParts } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider, trundler } from '@terrain/shared/testing/examples.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { Vector3 } from 'three/webgpu';
import { describe, expect, test } from 'vitest';
import { quickStanding } from './standing.ts';
import { type GroundAt, Stroll } from './strolling.ts';

const FRAME = 1 / 60;
const flat: GroundAt = () => ({ height: 0 });
const sloping: GroundAt = (x, z) => ({ height: 0.35 * z - 0.2 * x });
/** Where walks in the real valley begin: on the river's bank, up the hill and across it. */
const { groundAt: valley } = theValley();

/** Walks for some seconds, straight on from here, and gives what is seen in each frame. */
function walk(
  design: Design,
  metresPerSecond: number,
  { groundAt = flat, seconds = 2, from = { x: 0, z: 0, heading: 0 }, frame = FRAME } = {},
) {
  const stroll = new Stroll(quickStanding(design));
  const { heading } = from;
  return Array.from({ length: Math.round(seconds / frame) }, (_, i) => {
    const gone = i * frame * metresPerSecond;
    const x = from.x + Math.sin(heading) * gone;
    const z = from.z + Math.cos(heading) * gone;
    stroll.go(frame, { x, z, heading }, groundAt);
    const inWorld = ({ x, y, z }: { x: number; y: number; z: number }) =>
      new Vector3(x, y, z).applyQuaternion(stroll.turn).add(stroll.at);
    return stroll.volumes.map((one) => ({
      ...one,
      from: inWorld(one.from),
      to: inWorld(one.to),
      radius: one.fromRadius * one.tall,
    }));
  });
}
type Seen = ReturnType<typeof walk>[number];
const feet = (frame: Seen) => frame.filter(({ of }) => of === 'foot');
/** How far the sole is above the ground under it. */
const above = ({ from, radius }: Seen[number], groundAt = flat) =>
  from.y - radius - groundAt(from.x, from.z).height;
const long = ({ from, to }: Seen[number]) => from.distanceTo(to);

const legged: [string, Design][] = [
  ['two legs', strider],
  ['four legs', starter],
  ['six legs', trundler],
];

test('a creature that stands still is just as it stands, with its weight where the server has it', () => {
  const standing = quickStanding(starter);
  const [frame] = walk(starter, 0);
  frame?.forEach((one, i) => {
    const { from, to } = standing.volumes[i] as Volume;
    expect(
      one.from.distanceTo(new Vector3(from.x, from.y, from.z - standing.weightAt.z)),
    ).toBeLessThan(1e-6);
    expect(one.to.distanceTo(new Vector3(to.x, to.y, to.z - standing.weightAt.z))).toBeLessThan(
      1e-6,
    );
  });
});

describe.each(legged)('on %s', (_, design) => {
  test.each([1, 3, 8])('feet that are down stay where they are, at %d m/s', (speed) => {
    // One that hops is in the air for most of the time.
    const frames = walk(design, speed, { seconds: 4 }).slice(60);
    let down = 0;
    frames.slice(1).forEach((frame, i) => {
      feet(frame).forEach((foot, n) => {
        const before = feet(frames[i] as Seen)[n] as Seen[number];
        if (above(foot) > 0.002 || above(before) > 0.002) return;
        down++;
        // At this speed, a foot that is carried along goes a whole frame's way.
        expect(foot.from.distanceTo(before.from)).toBeLessThan(speed * FRAME * 0.25);
      });
    });
    expect(down).toBeGreaterThan(20);
  });

  test('every leg takes steps, and no leg gets longer or shorter', () => {
    const frames = walk(design, 3).slice(60);
    feet(frames[0] as Seen).forEach((_, n) => {
      const heights = frames.map((frame) => above(feet(frame)[n] as Seen[number]));
      expect(Math.max(...heights)).toBeGreaterThan(0.03);
      expect(Math.min(...heights)).toBeLessThan(0.002);
    });
    const standing = quickStanding(design).volumes;
    for (const frame of frames)
      frame.forEach((one, i) => {
        if (one.of !== 'thigh' && one.of !== 'shin') return;
        const { from, to } = standing[i] as Volume;
        expect(long(one)).toBeCloseTo(Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z), 5);
      });
  });

  test('feet are on the ground on a slope, whichever way it faces', () => {
    for (const heading of [0, 1, 2, 3, 4, 5]) {
      const from = { x: 0, z: 0, heading };
      const frame = walk(design, 0, { groundAt: sloping, from }).at(-1) as Seen;
      for (const foot of feet(frame)) expect(Math.abs(above(foot, sloping))).toBeLessThan(0.02);
    }
  });
});

test('after a stop, all four feet are back on the ground within a second', () => {
  const stroll = new Stroll(quickStanding(starter));
  const z = 5;
  for (let i = 0; i <= 100; i++) stroll.go(FRAME, { x: 0, z: i * 0.05, heading: 0 }, flat);
  for (let i = 0; i < 60; i++) stroll.go(FRAME, { x: 0, z, heading: 0 }, flat);
  const standing = new Stroll(quickStanding(starter));
  standing.go(FRAME, { x: 0, z, heading: 0 }, flat);
  // Only the feet: the rest of it breathes and looks around.
  stroll.volumes.forEach((one, i) => {
    if (one.of !== 'foot') return;
    expect(one.from.y).toBeCloseTo(standing.volumes[i]?.from.y ?? Number.NaN, 2);
    expect(one.from.z).toBeCloseTo(standing.volumes[i]?.from.z ?? Number.NaN, 2);
  });
});

test.each([
  ['with four legs', starter],
  ['without legs', withoutParts(starter, 'leg', 'foot')],
  ['long and without legs', ribbon],
])('a creature %s stays on top of the ground of the valley, and close to it', (_, design) => {
  for (const [x, z, heading] of [
    [0, 0, 0],
    [40, 10, 1.6],
    [-60, 30, -1.2],
    [90, -70, 2.5],
  ] as const) {
    const lowest = walk(design, 3, { groundAt: valley, seconds: 6, from: { x, z, heading } })
      .slice(1)
      .map((frame) => Math.min(...frame.map((one) => above(one, valley))));
    expect(Math.min(...lowest)).toBeGreaterThan(-0.08);
    expect(Math.max(...lowest)).toBeLessThan(0.15);
  }
});

test('it turns softly to where it is going, the short way round', () => {
  const stroll = new Stroll(quickStanding(starter));
  const ahead = () => new Vector3(0, 0, 1).applyQuaternion(stroll.turn);
  stroll.go(FRAME, { x: 0, z: 0, heading: 3 }, flat);
  stroll.go(FRAME, { x: 0, z: 0, heading: -3 }, flat);
  expect(ahead().x).toBeLessThan(0.14);
  expect(ahead().x).toBeGreaterThan(-0.1);
  expect(ahead().z).toBeLessThan(-0.95);
  for (let i = 0; i < 60; i++) stroll.go(FRAME, { x: 0, z: 0, heading: -3 }, flat);
  expect(ahead().x).toBeCloseTo(Math.sin(-3), 2);
});

test('a creature that is moved far away is there at once, and takes no giant steps', () => {
  const stroll = new Stroll(quickStanding(starter));
  stroll.go(FRAME, { x: 0, z: 0, heading: 0 }, flat);
  const before = JSON.stringify(stroll.volumes);
  stroll.go(FRAME, { x: 50, z: 50, heading: 0 }, flat);
  expect(stroll.at).toMatchObject({ x: 50, z: 50 });
  expect(JSON.stringify(stroll.volumes)).toBe(before);
});
