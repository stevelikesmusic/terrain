import { expect, test } from 'vitest';
import { Turns } from './turns.ts';

test.each([
  ['at the same moment', 0],
  ['after the clock was put back', -60_000],
])('of two pages opened %s, the later one keeps the game', (_, change) => {
  let now = 1_000_000;
  const turns = new Turns(() => now);
  const phone = turns.open('fern');
  now += change;
  const tablet = turns.open('fern');
  expect(turns.mayComeBack('fern', phone)).toBe(false);
  expect(turns.mayComeBack('fern', tablet)).toBe(true);
});
