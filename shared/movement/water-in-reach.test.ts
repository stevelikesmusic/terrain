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

const EAST = Math.PI / 2;
const facing = (x: number, z: number, heading = EAST) => ({ x, z, heading });
describe('water is within reach', () => {
  const banks = [
    ['a pond', { x: pond.x - pond.radius - 15, z: pond.z }],
    ['the river', { x: riverMiddle.x - map.river.halfWidth - 15, z: riverMiddle.z }],
    ['the stream', { x: streamMiddle.x - 15, z: streamMiddle.z }],
  ] as const;

  test.each(banks)(
    'from just short of the edge of %s, facing it, and not from further back',
    (_, from) => {
      expect(waterAt(from.x, from.z)).toBeUndefined();
      const edge = bank(from, 1);
      expect(waterInReach(facing(edge.x - 1.5, edge.z), REACH)).toBe(true);
      expect(waterInReach(facing(edge.x - 4, edge.z), REACH)).toBe(false);
    },
  );

  test.each(banks)('not from the edge of %s with its back or its side to it', (_, from) => {
    const edge = bank(from, 1);
    for (const heading of [-EAST, 0, Math.PI])
      expect(waterInReach(facing(edge.x - 1.5, edge.z, heading), REACH)).toBe(false);
  });

  test('a little to either side of straight ahead, and on every side of a pond', () => {
    for (const heading of [0, EAST, Math.PI, -EAST]) {
      const away = pond.radius + 1;
      const place = {
        x: pond.x - Math.sin(heading) * away,
        z: pond.z - Math.cos(heading) * away,
      };
      for (const aside of [-0.7, 0, 0.7])
        expect(waterInReach({ ...place, heading: heading + aside }, REACH)).toBe(true);
    }
  });

  test('in the water, whichever way it faces', () => {
    const edge = bank({ x: pond.x - pond.radius - 15, z: pond.z }, 1);
    for (const heading of [EAST, -EAST, 0, Math.PI]) {
      expect(waterInReach(facing(riverMiddle.x, riverMiddle.z, heading), REACH)).toBe(true);
      // Standing just inside the edge, where the bank is all there is behind it.
      expect(waterInReach(facing(edge.x + 0.25, edge.z, heading), REACH)).toBe(true);
    }
  });

  test('not on dry land far from water', () => {
    for (const heading of [EAST, -EAST, 0, Math.PI])
      expect(waterInReach(facing(-168, 32, heading), REACH)).toBe(false);
  });
});
