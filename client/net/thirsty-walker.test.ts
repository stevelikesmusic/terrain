import type { Place } from '@terrain/shared/movement/walk.ts';
import type { StepsMessage, WorldMessage } from '@terrain/shared/protocol/messages.ts';
import { expect, test } from 'vitest';
import { World } from '../../server/world.ts';
import { Walker } from './walker.ts';

const settings = {
  ticksPerSecond: 30,
  mostTicksToCatchUp: 15,
  stepsKeptWaiting: 4,
  waitsLessAfterSeconds: 8,
  pace: { walkMetresPerSecond: 3, runMetresPerSecond: 8 },
};
const FRAME = 1 / 60;
const forward = { x: 0, z: 1, run: false };

/** The real client and the real server world, with a link between them that takes this long each way. */
function game(delay: number) {
  const world = new World(settings);
  const { you, tickSeconds, pace } = world.join();
  const start = world.placeOf(you) as Place;
  const walker = new Walker({ start, pace, tickSeconds });
  const underWay: { due: number; arrive: () => void }[] = [];
  let [now, sinceTick] = [0, 0];
  const post = <T>(message: T, arrive: (m: T) => void) => {
    underWay.push({ due: now + delay, arrive: () => arrive(message) });
  };
  const frame = () => {
    now += FRAME;
    while (underWay[0] && underWay[0].due <= now) underWay.shift()?.arrive();
    const steps = walker.pass(FRAME, forward);
    if (steps) post<StepsMessage>(steps, (message) => world.receive(you, message));
    sinceTick += FRAME;
    if (sinceTick < tickSeconds - 1e-9) return;
    sinceTick -= tickSeconds;
    world.tick();
    post<WorldMessage>(world.seenBy(you), (message) => {
      const me = message.players.find((player) => player.id === you);
      if (message.slowed) walker.slow(message.slowed);
      if (me) walker.correct(me, message.confirmed);
    });
  };
  /** How far the drawn creature went in each frame of this long. */
  const play = (seconds: number) => {
    const went: number[] = [];
    for (let t = 0; t < seconds; t += FRAME) {
      const before = walker.shown();
      frame();
      went.push(walker.shown().z - before.z);
    }
    return went;
  };
  return { world, you, walker, play };
}

test.each([0.05, 0.25, 0.4])(
  'one who gets thirsty while walking, %d s from the server, slows and speeds up without being pulled back',
  (delay) => {
    const { world, you, walker, play } = game(delay);
    play(2);
    world.slow(you, 0.45);
    const slowing = play(3);
    // Never back, and never a jump forward either.
    expect(Math.min(...slowing)).toBeGreaterThan(0);
    expect(Math.max(...slowing)).toBeLessThan(3 * FRAME * 1.05);
    expect(slowing.at(-1)).toBeCloseTo(3 * 0.45 * FRAME, 4);
    world.slow(you, 1);
    const recovering = play(3);
    expect(Math.min(...recovering)).toBeGreaterThan(0.45 * 3 * FRAME * 0.95);
    expect(Math.max(...recovering)).toBeLessThan(3 * FRAME * 1.05);
    expect(recovering.at(-1)).toBeCloseTo(3 * FRAME, 4);
    // Both of them have it in the same place.
    const stepsBehind = 3 * (2 * delay + 0.2);
    expect(walker.shown().z - (world.placeOf(you) as Place).z).toBeLessThan(stepsBehind);
  },
);
