import { describe, expect, test } from 'vitest';
import type { Body } from './bodies-apart.ts';
import { far, isBetween, isShutIn } from './shut-in.ts';
import type { Pace } from './walk.ts';

const pace: Pace = {
  walkMetresPerSecond: 3,
  runMetresPerSecond: 8,
  turnAsideMetres: 0.5,
  roomMetres: 0.4,
};
const here = { x: 0, z: 0, heading: 0 };
const NOWHERE = { x: 0, z: 0 };
const round = (x: number, z: number): Body => ({
  ...{ x, z, heading: 0, behind: 0, ahead: 0 },
  room: 0.4,
});
/** Bodies shoulder to shoulder round `here`, on so many of 24 places from this one on. */
const arc = (from: number, many: number, far = 1.4): Body[] =>
  Array.from({ length: many }, (_, i) => {
    const turn = (2 * Math.PI * (from + i)) / 24;
    return round(Math.sin(turn) * far, Math.cos(turn) * far);
  });
const isShut = (players: Body[], wanted = NOWHERE, bodies: Body[] = []) =>
  isShutIn(here, wanted, pace, 2, { players, bodies });

test('how far two places are apart, wherever that is', () => {
  expect(far({ x: 5, z: 7 }, { x: 2, z: 3 })).toBe(5);
  expect(far({ x: 2, z: 3 }, { x: 5, z: 7 })).toBe(5);
});

describe('someone is shut in', () => {
  test('by friends all round, and not by a single one or by none', () => {
    expect(isShut(arc(0, 24))).toBe(true);
    expect(isShut([round(0, 1)])).toBe(false);
    expect(isShut([])).toBe(false);
  });

  test('also when they can only walk', () => {
    const slow = { ...pace, runMetresPerSecond: 0 };
    expect(isShutIn(here, NOWHERE, slow, 2, { players: arc(0, 24), bodies: [] })).toBe(true);
  });

  test('not by friends whom they can get round soon', () => {
    expect(isShut([round(0, 1)], { x: 0, z: 3 })).toBe(false);
    expect(isShut([round(1, 0)], { x: 3, z: 0 })).toBe(false);
  });

  test('not by animals, though friends stand behind them', () => {
    expect(isShut(arc(0, 24, 3), { x: 0, z: 3 }, arc(0, 24, 1.2))).toBe(false);
  });

  test('by friends on the way they want, though most other ways are open', () => {
    const cup = arc(-4, 9);
    const open = [3, 6, 9, 12, 15, 18, 21].map((i) => {
      const turn = (2 * Math.PI * i) / 24;
      return isShut(cup, { x: 3 * Math.sin(turn), z: 3 * Math.cos(turn) });
    });
    expect(isShut(cup, { x: 0, z: 3 })).toBe(true);
    expect(open).toEqual(open.map(() => false));
  });

  test('by friends round half of them, whichever half that is', () => {
    for (const from of [0, 6, 12, 18]) {
      expect(isShut(arc(from, 13))).toBe(true);
      expect(isShut(arc(from, 11))).toBe(false);
    }
  });
});

describe('someone is between friends', () => {
  const place = { x: 5, z: 7 };
  const at = (x: number, z: number) => round(5 + x, 7 + z);
  test.each([
    ['on two sides', [at(1, 0.2), at(-1, 0.1)], true],
    ['before and behind', [at(0.3, 1), at(0.1, -1)], true],
    ['on two sides, and a third', [at(1, 0), at(0.9, 0.5), at(-1, 0)], true],
    ['on one side', [at(1, 0.2), at(1, -0.3)], false],
    ['at a right angle', [at(1, 0), at(0, 1)], false],
    ['of whom one is far away', [at(1, 0), at(-2.1, 0)], false],
    ['of whom there is one', [at(1, 0)], false],
    ['of whom there is none', [], false],
  ])('%s', (_, friends, expected) => {
    expect(isBetween(place, friends, 2)).toBe(expected);
  });
});
