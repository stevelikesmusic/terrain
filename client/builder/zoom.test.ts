import { randomRuns } from '@terrain/shared/testing/random-runs.ts';
import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { CLOSEST, FARTHEST, WHOLE, type Zoom, zoomed } from './zoom.ts';

const free = { left: 0, top: 56, width: 800, height: 600 };
const middle = { x: 400, y: 356 };
/** Where something is on the screen that would be here if all of the creature were in view. */
const seen = (zoom: Zoom, { x, y }: { x: number; y: number }) => ({
  x: zoom.times * x + zoom.right,
  y: zoom.times * y + zoom.down,
});
const spot = fc.record({
  x: fc.integer({ min: 0, max: 800 }),
  y: fc.integer({ min: 56, max: 656 }),
});
const step = fc.record({ by: fc.double({ min: 0.3, max: 3, noNaN: true }), at: spot });

test('what is under the pointer stays there while the view gets closer', async () => {
  const stays = fc.property(spot, fc.double({ min: 1, max: CLOSEST, noNaN: true }), (at, by) => {
    const { x, y } = seen(zoomed(WHOLE, by, at, free), at);
    expect(x).toBeCloseTo(at.x, 6);
    expect(y).toBeCloseTo(at.y, 6);
  });
  await fc.assert(stays, randomRuns(200));
});

test('the view stops before it is too close or too far away', () => {
  expect(zoomed(WHOLE, 1000, middle, free).times).toBe(CLOSEST);
  expect(zoomed(WHOLE, 0.001, middle, free).times).toBe(FARTHEST);
});

test('however someone zooms, the creature cannot be lost, and is in the middle when all of it shows', async () => {
  const kept = fc.property(fc.array(step, { maxLength: 12 }), (steps) => {
    const zoom = steps.reduce((now, { by, at }) => zoomed(now, by, at, free), WHOLE);
    const from = seen(zoom, { x: 0, y: 56 });
    const to = seen(zoom, { x: 800, y: 656 });
    if (zoom.times >= 1) {
      // What was in view still covers all of the free part of the window.
      expect(Math.max(from.x, from.y - 56)).toBeLessThan(0.001);
      expect(Math.min(to.x - 800, to.y - 656)).toBeGreaterThan(-0.001);
    } else {
      expect((from.x + to.x) / 2).toBeCloseTo(middle.x, 6);
      expect((from.y + to.y) / 2).toBeCloseTo(middle.y, 6);
    }
  });
  await fc.assert(kept, randomRuns(200));
});

test('at its closest, the view stays where it is', () => {
  const closest = zoomed(WHOLE, CLOSEST, { x: 130, y: 500 }, free);
  expect(zoomed(closest, 1.5, { x: 700, y: 100 }, free)).toEqual(closest);
});

test('going back as far as someone came shows all of the creature again', () => {
  const [closer, back] = [Math.exp(0.24), Math.exp(-0.24)];
  const steps = [closer, closer, closer, back, back, back];
  const at = { x: 130, y: 500 };
  expect(steps.reduce((zoom, by) => zoomed(zoom, by, at, free), WHOLE)).toEqual(WHOLE);
});

test('two fingers that move together move the view with them', () => {
  const close = zoomed(WHOLE, 2, middle, free);
  const moved = zoomed(close, 1, middle, free, { x: 30, y: -20 });
  expect(moved).toEqual({ times: 2, right: close.right + 30, down: close.down - 20 });
});
