import { describe, expect, test } from 'vitest';
import { World } from '../../server/world.ts';
import tuning from '../../shared/tuning/tuning.json' with { type: 'json' };
import { Company } from './company.ts';

const TICK = 1 / 30;
const RUN = 8;
const still = { x: 0, z: 0, run: false };
const settings = {
  ticksPerSecond: 30,
  mostTicksToCatchUp: 15,
  stepsKeptWaiting: tuning.connection.stepsKeptWaiting.value,
  pace: { walkMetresPerSecond: 3, runMetresPerSecond: RUN },
};
/**
 * How far a runner may be ahead of or behind a perfectly steady run. The camera is 7 metres away, so on a screen 800
 * points high, 3 centimetres are 4 points: a third of a percent of what the runner covers in a second.
 */
const MOST_OFF_METRES = 0.03;
/** People can't tell a speed from one that is a tenth faster or slower, least of all for a moment. */
const MOST_CHANGE = 0.11;

/** The same uneven numbers from 0 to 1 every time. */
function chance(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

interface Link {
  /** One way, in seconds, and how much more or less than that it can be. */
  delay: number;
  uneven: number;
}

/** One player runs straight on while another watches. Says where both screens show the runner after every frame. */
function run({ delay, uneven }: Link, frames: number[]) {
  const random = chance(7);
  const world = new World(settings);
  let now = 100;
  const wire = () => {
    const underWay: { due: number; arrive: () => void }[] = [];
    let last = 0;
    return {
      post(arrive: () => void) {
        // Messages never overtake each other.
        last = Math.max(last, now + delay + (random() * 2 - 1) * uneven);
        underWay.push({ due: last, arrive });
      },
      deliver() {
        while (underWay[0] && underWay[0].due <= now) underWay.shift()?.arrive();
      },
    };
  };
  const devices = [0, 1].map(() => {
    const company = new Company();
    const [up, down] = [wire(), wire()];
    const welcome = { ...world.join(), turn: 1, friendsBehindSeconds: 0.1 };
    down.post(() => company.hear(welcome, now));
    return { you: welcome.you, company, up, down };
  });
  const [runner, watcher] = devices as [(typeof devices)[0], (typeof devices)[0]];
  const seen: { seconds: number; own: number; friend: number }[] = [];
  // The server's timer looks sixty times a second whether a tick is due.
  const dueAt = (tick: number) => 100 + tick * TICK + random() * (TICK / 2);
  let ticks = 1;
  let nextTick = dueAt(ticks);
  let frame = 0;
  let drawnAt = now;
  while (now < 114) {
    now += 0.001;
    for (const { up, down } of devices) {
      up.deliver();
      down.deliver();
    }
    if (now >= nextTick) {
      nextTick = dueAt(++ticks);
      world.tick();
      for (const { you, company, down } of devices) {
        const message = world.seenBy(you);
        down.post(() => company.hear(message, now));
      }
    }
    const length = frames[frame % frames.length] as number;
    if (now - drawnAt < length) continue;
    frame++;
    const passed = now - drawnAt;
    drawnAt = now;
    for (const { you, company, up } of devices) {
      const push = you === runner.you && now > 101 ? { x: 0, z: 1, run: true } : still;
      const steps = company.pass(passed, push);
      if (steps) up.post(() => world.receive(you, steps));
    }
    const own = runner.company.you()?.z ?? Number.NaN;
    const friend = watcher.company.others(now).get(runner.you)?.z ?? Number.NaN;
    // The first seconds are for setting off, and for getting to know the network.
    if (now > 104) seen.push({ seconds: now, own, friend });
  }
  return seen;
}

/** How unlike a perfectly steady run it is. */
function unevenness(seen: { seconds: number; metres: number }[]) {
  const ahead = seen.map(({ seconds, metres }) => metres - RUN * seconds).sort((a, b) => a - b);
  const middle = ahead[Math.floor(ahead.length / 2)] as number;
  const most = Math.max(...ahead.map((metres) => Math.abs(metres - middle)));
  const speeds = seen.slice(1).map(({ seconds, metres }, i) => {
    const before = seen[i] as (typeof seen)[0];
    return (metres - before.metres) / (seconds - before.seconds);
  });
  return { most, change: Math.max(...speeds.map((speed) => Math.abs(speed / RUN - 1))) };
}

describe.each([
  ['1 ms', { delay: 0.001, uneven: 0.001 }],
  ['5 ms', { delay: 0.005, uneven: 0.003 }],
  ['30 ms', { delay: 0.03, uneven: 0.01 }],
  ['100 ms', { delay: 0.1, uneven: 0.02 }],
])('over an uneven network of %s each way', (_, link) => {
  describe.each([
    ['60 frames a second', [1 / 60]],
    ['120 frames a second', [1 / 120]],
    ['uneven frames', [0.016, 0.1, 0.033, 0.008, 0.05]],
  ])('at %s', (_, frames) => {
    test.each([
      ['your own creature', 'own'],
      ["a friend's creature", 'friend'],
    ] as const)('%s runs evenly', (_, whose) => {
      const seen = run(link, frames).map((at) => ({ seconds: at.seconds, metres: at[whose] }));
      const { most, change } = unevenness(seen);
      expect(most).toBeLessThan(MOST_OFF_METRES);
      expect(change).toBeLessThan(MOST_CHANGE);
    });
  });
});
