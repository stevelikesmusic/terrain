import { describe, expect, test } from 'vitest';
import { theValley } from '../world/valley.ts';
import map from '../world/valley.json' with { type: 'json' };
import { waterInReach } from './water-in-reach.ts';

const { waterAt } = theValley();
const REACH = 2;

/** Goes east or west from dry land until there is water this far ahead. Returns how far it is from here. */
function bank(from: { x: number; z: number }, towards: 1 | -1) {
  for (let metres = 0; metres < 60; metres += 0.25) {
    const x = from.x + metres * towards;
    if (waterAt(x, from.z)) return { x, z: from.z };
  }
  throw new Error('No water there');
}

const pond = map.ponds[0] as (typeof map.ponds)[number];
const course = map.river.course;
const riverMiddle = course[Math.floor(course.length / 2)] as (typeof course)[number];
const stream = map.stream.points;
const streamMiddle = stream[Math.floor(stream.length / 2)] as (typeof stream)[number];

describe('water is within reach', () => {
  test.each([
    ['a pond', { x: pond.x - pond.radius - 15, z: pond.z }],
    ['the river', { x: riverMiddle.x - map.river.halfWidth - 15, z: riverMiddle.z }],
    ['the stream', { x: streamMiddle.x - 15, z: streamMiddle.z }],
  ])('from just short of the edge of %s, and not from further back', (_, from) => {
    expect(waterAt(from.x, from.z)).toBeUndefined();
    const edge = bank(from, 1);
    expect(waterInReach({ x: edge.x - 1.5, z: edge.z }, REACH)).toBe(true);
    expect(waterInReach({ x: edge.x - 4, z: edge.z }, REACH)).toBe(false);
  });

  test('whichever side of the creature it is on', () => {
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const away = pond.radius + 1;
      expect(waterInReach({ x: pond.x + dx * away, z: pond.z + dz * away }, REACH)).toBe(true);
    }
  });

  test('in the water, even far from any bank', () => {
    expect(waterInReach(riverMiddle, REACH)).toBe(true);
    expect(waterInReach(pond, REACH)).toBe(true);
  });

  test('not on dry land far from water', () => {
    expect(waterInReach({ x: -168, z: 32 }, REACH)).toBe(false);
  });
});
