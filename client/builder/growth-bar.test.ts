import { isAllowed } from '@terrain/shared/biology/allowance.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { change, tuning } from '@terrain/shared/testing/bodies.ts';
import { expect, test } from 'vitest';
import { growthBar } from './growth-bar.ts';
import { addLegs, resize, stretch } from './shaping.ts';

const { budget } = tuning.growth;
const longer = stretch(starter, 200).design;
const giant = change(starter, (d) => {
  for (const segment of d.spine) Object.assign(segment, { length: 500, width: 700 });
});

test('a creature that nobody pulls shows what it uses, and what is left', () => {
  const { used, taking, giving, left } = growthBar(starter, starter, tuning);
  expect([taking, giving]).toEqual([0, 0]);
  expect(used).toBeGreaterThan(0.5);
  expect(left).toBe(Math.floor(budget * (1 - used)));
});

test('a pull shows what it will take, on top of what is used already', () => {
  const now = growthBar(starter, starter, tuning);
  const pulled = growthBar(starter, longer, tuning);
  expect(pulled.used).toBeCloseTo(now.used, 9);
  expect(pulled.taking).toBeGreaterThan(0.01);
  expect(pulled.giving).toBe(0);
  expect(pulled.left).toBeLessThan(now.left);
  // And after letting go, that is what is used.
  expect(growthBar(longer, longer, tuning).used).toBeCloseTo(pulled.used + pulled.taking, 9);
});

test('a pull that makes it smaller shows what it will give back', () => {
  const pulled = growthBar(longer, starter, tuning);
  expect(pulled.used).toBeCloseTo(growthBar(starter, starter, tuning).used, 9);
  expect(pulled.giving).toBeGreaterThan(0.01);
  expect(pulled.taking).toBe(0);
});

test('every part takes growth: a longer tail, a bigger head and more legs', () => {
  const taking = (design: typeof starter) => growthBar(starter, design, tuning).taking;
  expect(taking(resize(starter, ['tail', 'length'], 1500).design)).toBeGreaterThan(0.005);
  expect(taking(resize(starter, ['head', 'width'], 100).design)).toBeGreaterThan(0.005);
  expect(taking(addLegs(starter)?.design ?? starter)).toBeGreaterThan(0.05);
});

test('what does not fit fills the bar and no more, and says that it is too much', () => {
  const now = growthBar(starter, giant, tuning);
  expect(isAllowed(giant, tuning)).toBe(false);
  expect(now.used + now.taking).toBeCloseTo(1, 9);
  expect(now).toMatchObject({ left: 0, isTooMuch: true });
  expect(growthBar(giant, giant, tuning)).toMatchObject({ used: 1, taking: 0, left: 0 });
  expect(growthBar(starter, longer, tuning).isTooMuch).toBe(false);
});

test('the bar follows the total in the tuning file', () => {
  const twice = { ...tuning, growth: { ...tuning.growth, budget: budget * 2 } };
  const [once, more] = [tuning, twice].map((one) => growthBar(starter, starter, one).used);
  expect(more).toBeCloseTo((once ?? 0) / 2, 9);
});
