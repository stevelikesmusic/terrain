import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { newComplaints } from './complaints.ts';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('each trouble is told once an hour, even when several take turns', () => {
  const told = vi.spyOn(console, 'error').mockImplementation(() => {});
  const complain = newComplaints('About:');
  const [full, locked] = [new Error('full'), new Error('locked')];
  for (let i = 0; i < 10; i++) {
    complain(full);
    complain(locked);
  }
  expect(told.mock.calls).toEqual([
    ['About:', full],
    ['About:', locked],
  ]);
  vi.advanceTimersByTime(3_600_001);
  complain(full);
  expect(told).toHaveBeenCalledTimes(3);
});

test('troubles that are all different do not fill the memory or the terminal', () => {
  const told = vi.spyOn(console, 'error').mockImplementation(() => {});
  const complain = newComplaints('About:');
  for (let i = 0; i < 1000; i++) complain(new Error(`trouble ${i}`));
  expect(told.mock.calls.length).toBeLessThanOrEqual(20);
});
