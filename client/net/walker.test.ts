import type { Pace, Place } from '@terrain/shared/movement/walk.ts';
import type { ServerMessage, StepsMessage } from '@terrain/shared/protocol/messages.ts';
import { describe, expect, test } from 'vitest';
import { World } from '../../server/world.ts';
import { saplingsOf } from '../../shared/world/saplings.ts';
import { theValley } from '../../shared/world/valley.ts';
import map from '../../shared/world/valley.json' with { type: 'json' };
import { Walker } from './walker.ts';

const settings = {
  ticksPerSecond: 30,
  mostTicksToCatchUp: 15,
  stepsKeptWaiting: 4,
  waitsLessAfterSeconds: 2,
  pace: { walkMetresPerSecond: 2, runMetresPerSecond: 6 },
};
const FRAME = 1 / 60;
const forward = { x: 0, z: 1, run: false };
const still = { x: 0, z: 0, run: false };
const apart = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.z - b.z);

/** The real client and the real server world, with a link between them that delays and loses messages. */
function game({
  delay,
  loses,
  pace: set = settings.pace,
}: {
  delay: number;
  loses: (message: number) => boolean;
  pace?: Pace;
}) {
  const world = new World({ ...settings, pace: set });
  const { you, tickSeconds, pace } = world.join();
  const onServer = () => world.seenBy(you).players.find((player) => player.id === you) as Place;
  const walker = new Walker({ start: onServer(), pace, tickSeconds });
  const underWay: { due: number; arrive: () => void }[] = [];
  let sent = 0;
  let now = 0;
  let sinceTick = 0;
  const post = <T extends ServerMessage | StepsMessage>(message: T, arrive: (m: T) => void) => {
    if (!loses(sent++)) underWay.push({ due: now + delay, arrive: () => arrive(message) });
  };
  const frame = (push: typeof forward) => {
    now += FRAME;
    while (underWay[0] && underWay[0].due <= now) underWay.shift()?.arrive();
    const steps = walker.pass(FRAME, push);
    if (steps) post(steps, (message) => world.receive(you, message));
    sinceTick += FRAME;
    if (sinceTick >= tickSeconds - 1e-9) {
      sinceTick -= tickSeconds;
      world.tick();
      post(world.seenBy(you), (message) => {
        const me = message.players.find((player) => player.id === you);
        if (me) walker.correct(me, message.confirmed);
      });
    }
  };
  const play = (seconds: number, push: typeof forward) => {
    let biggestJump = 0;
    for (let t = 0; t < seconds; t += FRAME) {
      const before = walker.shown();
      frame(push);
      biggestJump = Math.max(biggestJump, apart(before, walker.shown()));
    }
    return { biggestJump };
  };
  return { walker, play, onServer, world, you };
}

const goodLink = { delay: 0.01, loses: () => false };
/** 200 ms each way, and every fifth message lost. */
const badLink = { delay: 0.2, loses: (message: number) => message % 5 === 0 };

describe('walking', () => {
  test('starts at once, however slow the link', () => {
    const { walker, play, onServer } = game(badLink);
    const start = walker.shown();
    play(0.1, forward);
    expect(apart(start, walker.shown())).toBeGreaterThan(0.1);
    expect(apart(start, onServer())).toBe(0);
  });

  test.each([
    ['good', goodLink],
    ['slow and lossy', badLink],
  ])('ends where the server says, over a %s link', (_, link) => {
    const { walker, play, onServer } = game(link);
    const start = walker.shown();
    play(3, forward);
    play(2, { x: 1, z: 0, run: true });
    play(2, still);
    expect(apart(walker.shown(), onServer())).toBeLessThan(0.01);
    expect(apart(start, onServer())).toBeGreaterThan(10);
  });

  test.each([
    ['good', goodLink],
    ['slow and lossy', badLink],
  ])('is smooth over a %s link: no frame jumps further than walking takes it', (_, link) => {
    const { play } = game(link);
    // 2 m/s for a sixtieth of a second is 33 mm.
    expect(play(5, forward).biggestJump).toBeLessThan(0.036);
  });

  test('messages stay small while the server is silent', () => {
    const walker = new Walker({
      start: { x: 0, z: 0, heading: 0 },
      pace: settings.pace,
      tickSeconds: 1 / 30,
    });
    let longest = 0;
    for (let i = 0; i < 600; i++)
      longest = Math.max(longest, walker.pass(FRAME, forward)?.steps.length ?? 0);
    expect(longest).toBe(60);
  });

  test('the server hears from a walking player once a tick, not once a frame', () => {
    const walker = new Walker({
      start: { x: 0, z: 0, heading: 0 },
      pace: settings.pace,
      tickSeconds: 0.1,
    });
    let messages = 0;
    for (let i = 0; i < 95; i++) if (walker.pass(0.02, forward)) messages++;
    // 95 frames of 20 ms are 1.9 seconds. Rounding may put the last tick just after the end.
    expect(messages).toBeGreaterThanOrEqual(18);
    expect(messages).toBeLessThanOrEqual(19);
  });

  test('a player standing still with nothing unconfirmed sends nothing', () => {
    const { walker, play } = game(goodLink);
    play(1, forward);
    play(1, still);
    expect(walker.pass(0.2, still)).toBeUndefined();
  });
});

describe('when the server disagrees', () => {
  test('a small difference is blended away instead of jumping', () => {
    const { walker, play } = game(goodLink);
    play(1, still);
    const before = walker.shown();
    walker.correct({ ...before, x: before.x + 0.5, z: before.z - 0.5 }, 0);
    expect(apart(before, walker.shown())).toBeLessThan(0.001);
    let last = walker.shown();
    for (let i = 0; i < 60; i++) {
      walker.pass(FRAME, still);
      const next = walker.shown();
      expect(next.x).toBeGreaterThanOrEqual(last.x);
      expect(next.z).toBeLessThanOrEqual(last.z);
      expect(apart(next, last)).toBeLessThan(0.1);
      last = next;
    }
    expect(last.x).toBeCloseTo(before.x + 0.5, 2);
    expect(last.z).toBeCloseTo(before.z - 0.5, 2);
  });

  test('a large difference, such as being moved to the nest, is shown at once', () => {
    const { walker } = game(goodLink);
    walker.correct({ x: 100, z: 50, heading: 0 }, 0);
    expect(walker.shown()).toMatchObject({ x: 100, z: 50 });
  });
});

/** Frames of these lengths, over and over, until this much time has passed. */
function framesOf(lengths: number[], seconds: number) {
  const frames: number[] = [];
  let left = seconds;
  for (let i = 0; left > 1e-9; i++) {
    const length = Math.min(left, lengths[i % lengths.length] ?? left);
    frames.push(length);
    left -= length;
  }
  return frames;
}

describe.each([
  ['16 ms', [0.016]],
  ['33 ms', [0.033]],
  ['50 ms', [0.05]],
  ['100 ms', [0.1]],
  ['uneven', [0.016, 0.1, 0.033, 0.016, 0.05]],
  ['a pause of 5 seconds between', [0.016, 5]],
])('with frames of %s', (_, lengths) => {
  const start = { x: 0, z: 0, heading: 0 };
  const newWalker = () => new Walker({ start, pace: settings.pace, tickSeconds: 1 / 30 });

  test('a correction fades at the same speed as ever, and never swings past or grows', () => {
    const walker = newWalker();
    walker.correct({ ...start, x: 0.5 }, 0);
    let passed = 0;
    let last = 0.5;
    for (const seconds of framesOf(lengths, 6)) {
      walker.pass(seconds, still);
      passed += seconds;
      const left = 0.5 - walker.shown().x;
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left).toBeLessThanOrEqual(last);
      // It halves ten times a second.
      expect(left).toBeCloseTo(0.5 * 0.5 ** (passed * 10), 6);
      last = left;
    }
    expect(last).toBeLessThan(0.001);
  });

  test('walking covers the same ground in the same time', () => {
    const walker = newWalker();
    for (const seconds of framesOf(lengths, 6)) walker.pass(seconds, forward);
    // Ticks are whole, so the last one may be still to come.
    expect(walker.shown().z).toBeGreaterThan(12 - 0.14);
    expect(walker.shown().z).toBeLessThanOrEqual(12 + 1e-6);
  });
});

test("a device predicts that its creature stops at the valley's edge, as the server will", () => {
  const pace = { ...settings.pace, stopShortOfEdgeMetres: 8 };
  const walker = new Walker({
    start: { x: 0, z: map.half - 9, heading: 0 },
    pace,
    tickSeconds: 0.1,
  });
  for (let i = 0; i < 120; i++) walker.pass(FRAME, { x: 0, z: 1, run: true });
  expect(walker.shown().z).toBe(map.half - 8);
});

test('pushing against the edge over a slow, lossy link never pulls the creature back', () => {
  // The edge is three metres from where players start, so it is soon reached.
  const pace = { ...settings.pace, stopShortOfEdgeMetres: map.half - 3 };
  const link = game({ delay: 0.25, loses: (message) => message % 4 === 0, pace });
  // The device can draw nothing of its own creature until the server has said where it is.
  link.play(1, still);
  let furthest = 0;
  for (let i = 0; i < 300; i++) {
    link.play(FRAME, { x: 0.6, z: 0.8, run: true });
    const { z } = link.walker.shown();
    expect(z).toBeGreaterThanOrEqual(furthest - 1e-9);
    expect(z).toBeLessThanOrEqual(3 + 1e-9);
    furthest = z;
  }
  expect(furthest).toBeCloseTo(3, 9);
  expect(link.walker.shown().x).toBeCloseTo(3, 9);
});

test('a device foresees the same way round saplings as the server takes, so none pulls it back', () => {
  const pace = { ...settings.pace, roomMetres: 0.4, turnAsideMetres: 0.5 };
  // South of where players start is forest, and a run that way meets stems.
  const sapling = saplingsOf(theValley()).find(({ x, z }) => Math.abs(x) < 8 && z > 0 && z < 40);
  if (!sapling) throw new Error('no sapling ahead');
  const link = game({ delay: 0.1, loses: () => false, pace });
  link.play(1, still);
  const way = Math.hypot(sapling.x, sapling.z);
  const at = { x: sapling.x / way, z: sapling.z / way, run: true };
  let nearest = Number.POSITIVE_INFINITY;
  let jump = 0;
  for (let i = 0; i < 60 * (way / 6 + 0.5); i++) {
    jump = Math.max(jump, link.play(FRAME, at).biggestJump);
    nearest = Math.min(nearest, apart(link.walker.shown(), { ...sapling, heading: 0 }));
  }
  expect(nearest).toBeLessThan(sapling.radius + pace.roomMetres + 0.3);
  expect(nearest).toBeGreaterThan(sapling.radius + pace.roomMetres - 0.05);
  expect(jump).toBeLessThan(6 * FRAME * 1.6);
});

describe('a creature that is told it is nowhere, or works that out itself', () => {
  const start = { x: 5, z: 6, heading: 0 };
  // This is what a place that is no number looks like once it has been in a message.
  const nowhere = { x: null, z: 6, heading: 0 } as unknown as Place;
  const TICK_SECONDS = 1 / settings.ticksPerSecond;

  test('stays where it is, and goes by the next good word', () => {
    const walker = new Walker({ start, pace: settings.pace, tickSeconds: TICK_SECONDS });
    walker.correct(nowhere, 0);
    walker.correct({ ...start, x: Number.NaN }, 0);
    expect(walker.shown()).toEqual(start);
    walker.correct({ ...start, x: 7 }, 0);
    for (let i = 0; i < 120; i++) walker.pass(FRAME, still);
    expect(walker.shown().x).toBeCloseTo(7, 3);
  });

  test('takes no step that leads nowhere, and still sends it for the server to decide', () => {
    const pace = { ...settings.pace, walkMetresPerSecond: Number.NaN };
    const walker = new Walker({ start, pace, tickSeconds: TICK_SECONDS });
    const sent = Array.from({ length: 4 }, () => walker.pass(FRAME, forward));
    expect(walker.shown()).toEqual(start);
    expect(sent.some((message) => message !== undefined)).toBe(true);
    walker.correct({ ...start, z: 6.1 }, 2);
    expect(Number.isFinite(walker.shown().z)).toBe(true);
  });
});
