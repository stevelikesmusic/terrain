import { describe, expect, test } from 'vitest';
import { ServerClock } from './server-clock.ts';

const TICK = 1 / 30;

/** Hears a message for every tick, each arriving after this delay. Server time runs 500 seconds ahead. */
function hearing(clock: ServerClock, from: number, until: number, delay: (tick: number) => number) {
  for (let tick = Math.ceil(from / TICK); tick * TICK < until; tick++)
    clock.hear(500 + tick * TICK, tick * TICK + delay(tick));
}

test('it follows the messages that took least time, so a shaky network does not shake the world', () => {
  const clock = new ServerClock();
  hearing(clock, 0, 5, (tick) => 0.02 + (tick % 7) * 0.02);
  for (const now of [5, 5.3, 5.9]) expect(clock.at(now)).toBeCloseTo(500 + now - 0.02, 2);
});

describe.each([
  ['16 ms', [0.016]],
  ['100 ms', [0.1]],
  ['uneven', [0.016, 0.1, 0.033]],
])('asked in frames of %s', (_, frames) => {
  test('it never stops, jumps or runs backwards while the network gets slower and faster', () => {
    const clock = new ServerClock();
    hearing(clock, 0, 3, () => 0.02);
    let now = 3;
    let last = clock.at(now);
    for (let i = 0; now < 20; i++) {
      const seconds = frames[i % frames.length] ?? 0;
      // Slow between 6 and 12 seconds, by as much as a phone changing from Wi-Fi to its own network.
      hearing(clock, now, now + seconds, (tick) =>
        tick * TICK > 6 && tick * TICK < 12 ? 0.3 : 0.02,
      );
      now += seconds;
      const next = clock.at(now);
      expect((next - last) / seconds).toBeGreaterThan(0.85);
      expect((next - last) / seconds).toBeLessThan(1.15);
      last = next;
    }
    expect(last).toBeCloseTo(500 + now - 0.02, 1);
  });
});

test('after a long gap it goes straight to the right time', () => {
  const clock = new ServerClock();
  hearing(clock, 0, 1, () => 0.02);
  clock.at(1);
  // The server stood still for a minute, as a laptop does while it sleeps.
  for (let tick = 0; tick < 90; tick++) clock.hear(501 + tick * TICK, 61 + tick * TICK);
  expect(clock.at(64)).toBeCloseTo(504, 1);
});
