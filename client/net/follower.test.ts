import { expect, test } from 'vitest';
import { Follower } from './follower.ts';

const place = (x: number, heading = 0) => ({ x, z: 0, heading });

function following(...known: [seconds: number, x: number, heading?: number][]) {
  const follower = new Follower();
  for (const [seconds, x, heading] of known) follower.add(seconds, place(x, heading));
  return follower;
}

test('a friend is drawn between the two places around that moment', () => {
  expect(following([1, 10], [2, 20], [3, 40]).at(2.5)).toEqual(place(30));
});

test('a lost message leaves no gap in the movement', () => {
  expect(following([1, 10], [4, 40]).at(2)?.x).toBeCloseTo(20);
});

test('a friend stays put before the first and after the last known place', () => {
  const follower = following([1, 10], [2, 20]);
  expect(follower.at(0)).toEqual(place(10));
  expect(follower.at(9)).toEqual(place(20));
});

test('a friend turns the short way round', () => {
  const heading = following([0, 0, 3], [1, 0, -3]).at(0.5)?.heading ?? 0;
  // From 3 to -3 the short way passes through half a turn, not through 0.
  expect(Math.cos(heading)).toBeCloseTo(-1, 5);
});

test('messages that arrive late or twice do not send a friend backwards', () => {
  const follower = following([1, 10], [3, 30], [2, 999], [3, 999]);
  expect(follower.at(2)?.x).toBeCloseTo(20);
  expect(follower.at(3)?.x).toBe(30);
});

test('nothing is drawn before anything is known', () => {
  expect(new Follower().at(1)).toBeUndefined();
});
