import { expect, test } from 'vitest';
import type { Design } from '../design/format.ts';
import { starter } from '../design/starter.ts';
import { change, tuning, withoutParts } from '../testing/bodies.ts';
import { ribbon, trundler } from '../testing/examples.ts';
import { swimmingOf } from './swimming.ts';

const speed = (design: Design) => swimmingOf(design, tuning).swimMetresPerSecond;

test('the first creature swims as fast as the tuning file says, and others by what their body can do', () => {
  expect(speed(starter)).toBe(tuning.swimming.metresPerSecond);
  expect(speed(ribbon)).toBeGreaterThan(speed(starter) * 1.3);
  expect(speed(trundler)).toBeLessThan(speed(starter) * 0.9);
  expect(speed(withoutParts(starter, 'tail'))).toBeLessThan(speed(starter));
});

test('the slowest swimmer is still fun to play', () => {
  const stiff = change(withoutParts(trundler, 'tail', 'fin'), (d) => {
    for (const segment of d.spine) segment.hardness = 100;
  });
  expect(speed(stiff)).toBeGreaterThanOrEqual(
    tuning.swimming.metresPerSecond * tuning.pace.slowestShare,
  );
});
