import { expect, test } from 'vitest';
import { reopening } from './reopening.ts';

/** Loses the picture at each of these times, in seconds, and says each time whether the game opens itself again. */
function losses(...times: number[]) {
  let remembered: string | null = null;
  return times.map((seconds) => {
    const { allowed, remember } = reopening(remembered, seconds * 1000);
    remembered = remember;
    return allowed;
  });
}

test('a lost picture comes back by itself, but not over and over', () => {
  expect(losses(0, 10, 20, 30)).toEqual([true, true, false, false]);
});

test('after a quiet while it comes back by itself again, however often that happens', () => {
  expect(losses(0, 10, 100, 110, 200, 210)).toEqual([true, true, true, true, true, true]);
});

test('nonsense in what was remembered does not stop the game from coming back', () => {
  for (const nonsense of ['', '{', 'null', '{}', '["a"]'])
    expect(reopening(nonsense, 0).allowed).toBe(true);
});
