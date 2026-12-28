import { walk } from '@terrain/shared/movement/walk.ts';
import { expect, test } from 'vitest';
import { pushFrom } from './push.ts';

const start = { x: 0, z: 0, heading: 0 };
const pace = { walkMetresPerSecond: 1, runMetresPerSecond: 3 };
const ahead = { right: 0, forward: 1, run: false };
const toTheRight = { right: 1, forward: 0, run: false };

test.each([
  ['+z', 0, { x: 0, z: 1 }, { x: -1, z: 0 }],
  ['+x', Math.PI / 2, { x: 1, z: 0 }, { x: 0, z: 1 }],
])(
  'looking along %s, forward goes that way and right goes to the right of it',
  (_, looking, forward, right) => {
    const wentForward = walk(start, pushFrom(ahead, looking), pace, 1);
    expect(wentForward.x).toBeCloseTo(forward.x);
    expect(wentForward.z).toBeCloseTo(forward.z);
    const wentRight = walk(start, pushFrom(toTheRight, looking), pace, 1);
    expect(wentRight.x).toBeCloseTo(right.x);
    expect(wentRight.z).toBeCloseTo(right.z);
  },
);

test('running is passed on, and standing still stays still whichever way the player looks', () => {
  expect(pushFrom({ ...ahead, run: true }, 1).run).toBe(true);
  expect(walk(start, pushFrom({ right: 0, forward: 0, run: true }, 1), pace, 1)).toEqual(start);
});
