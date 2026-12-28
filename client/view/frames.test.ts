import { expect, test } from 'vitest';
import { FrameRate, FrameTimer } from './frames.ts';

test('each frame is told how long ago the last one was', () => {
  const timer = new FrameTimer();
  expect(timer.secondsAt(5000)).toBe(0);
  expect(timer.secondsAt(5016)).toBeCloseTo(0.016);
  expect(timer.secondsAt(5049)).toBeCloseTo(0.033);
});

test('after a pause, such as a hidden tab, the game does not leap ahead', () => {
  const timer = new FrameTimer();
  timer.secondsAt(0);
  expect(timer.secondsAt(60_000)).toBeLessThanOrEqual(0.1);
  expect(timer.secondsAt(60_020)).toBeCloseTo(0.02);
});

/** The readings after frames that took these many milliseconds each. */
function readings(frames: number[]) {
  const rate = new FrameRate();
  let now = 1000;
  rate.frameAt(now);
  return frames.flatMap((ms) => {
    now += ms;
    return rate.frameAt(now) ?? [];
  });
}

test('the frame rate is read about once a second, with the slowest frame of that second', () => {
  const smooth = Array<number>(100).fill(20);
  expect(readings(smooth)).toEqual([
    { framesPerSecond: 50, slowestMs: 20 },
    { framesPerSecond: 50, slowestMs: 20 },
  ]);
  // One long stall hides in an average, though a player feels it.
  const stalled = [...Array<number>(40).fill(20), 200];
  expect(readings(stalled)).toEqual([{ framesPerSecond: 41, slowestMs: 200 }]);
});

test('time spent hidden is not counted as slow', () => {
  const smooth = Array<number>(50).fill(20);
  expect(readings([...smooth, 60_000, ...smooth])).toEqual([
    { framesPerSecond: 50, slowestMs: 20 },
    { framesPerSecond: 50, slowestMs: 20 },
  ]);
});
