import { expect, test } from 'vitest';
import type { Body } from './bodies-apart.ts';
import { Past } from './past.ts';

const bodies = (x: number): Body[] => [{ x, z: 0, heading: 0, behind: 0, ahead: 0, room: 1 }];

test('finds where bodies were at a tick, or at the last one before it that is known', () => {
  const past = new Past(5);
  expect(past.at(3)).toBeUndefined();
  for (const tick of [10, 11, 14]) past.add(tick, bodies(tick));
  expect(past.at(11)).toEqual({ tick: 11, bodies: bodies(11) });
  expect(past.at(13)).toEqual({ tick: 11, bodies: bodies(11) });
  expect(past.at(99)?.tick).toBe(14);
  // Someone who didn't say when gets them as they are now.
  expect(past.at()?.tick).toBe(14);
});

test('forgets what is too old, and then gives the oldest that it knows', () => {
  const past = new Past(3);
  for (let tick = 1; tick <= 3; tick++) past.add(tick, bodies(tick));
  expect(past.at(1)?.tick).toBe(1);
  past.add(4, bodies(4));
  expect(past.at(1)?.tick).toBe(2);
});
