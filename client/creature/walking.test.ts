import type { Design } from '@terrain/shared/design/format.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import { strideMetres } from '@terrain/shared/movement/stride.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider, trundler } from '@terrain/shared/testing/examples.ts';
import { crowdedLegs, randomDesign } from '@terrain/shared/testing/random-designs.ts';
import { randomRuns } from '@terrain/shared/testing/random-runs.ts';
import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { standing } from './standing.ts';
import { Walking } from './walking.ts';

const START: Place = { x: 0, z: 0, heading: 0 };
const MOST_STEPS = 5;
const settings = { stride: tuning.stride, mostStepsPerSecond: MOST_STEPS };

interface Print {
  leg: string;
  onGround: boolean;
  x: number;
  z: number;
}

/** Moves a creature and notes where in the world each foot is after every frame. */
function journey(design: Design, seconds: number, frame: number, at: (time: number) => Place) {
  const walking = new Walking(design, settings, at(0));
  const frames: Print[][] = [];
  for (let time = frame; time <= seconds + 1e-9; time += frame) {
    const place = at(time);
    walking.move(place, frame);
    const [sin, cos] = [Math.sin(place.heading), Math.cos(place.heading)];
    frames.push(
      walking.body().legs.map(({ id, side, ankle, onGround }) => ({
        leg: `${id} ${side}`,
        onGround,
        x: place.x + ankle.x * cos + ankle.z * sin,
        z: place.z - ankle.x * sin + ankle.z * cos,
      })),
    );
  }
  return { walking, frames };
}
/** How many metres the feet move while they are on the ground, at most for one foot between two frames. */
function sliding(frames: Print[][]) {
  let most = 0;
  frames.slice(1).forEach((prints, i) => {
    prints.forEach((print, leg) => {
      const before = frames[i]?.[leg];
      if (!before?.onGround || !print.onGround) return;
      most = Math.max(most, Math.hypot(print.x - before.x, print.z - before.z));
    });
  });
  return most;
}
/** How often each leg is lifted. */
const lifts = (frames: Print[][]) =>
  (frames[0] ?? []).map(
    (_, leg) =>
      frames.filter((prints, i) => !prints[leg]?.onGround && frames[i - 1]?.[leg]?.onGround).length,
  );
const forward = (metresPerSecond: number) => (time: number) => ({
  ...START,
  z: metresPerSecond * time,
});
const running = (design: Design) => MOST_STEPS * strideMetres(design, tuning);

describe('feet', () => {
  test.each([
    ['walking', (design: Design) => running(design) * 0.3],
    ['running', running],
  ])('stay where they are put while a creature is %s', async (_, speed) => {
    const holds = (design: Design) => {
      if (strideMetres(design, tuning) === 0) return;
      const { frames } = journey(design, 3, 1 / 60, forward(speed(design)));
      expect(sliding(frames)).toBeLessThan(0.001);
    };
    for (const design of [strider, trundler]) holds(design);
    await fc.assert(fc.property(randomDesign, holds), randomRuns(20));
  });

  test('take turns: every leg that carries the body is lifted, and none more than 5 times a second', async () => {
    const steps = (design: Design) => {
      if (strideMetres(design, tuning) === 0) return;
      const { frames } = journey(design, 4, 1 / 60, forward(running(design)));
      const carrying = standing(design).legs.map(({ onGround }) => onGround);
      lifts(frames).forEach((times, leg) => {
        if (carrying[leg]) expect(times).toBeGreaterThan(1);
        expect(times).toBeLessThanOrEqual(4 * MOST_STEPS + 1);
      });
    };
    await fc.assert(fc.property(randomDesign, steps), randomRuns(20));
  });

  test.each([16, 33, 50, 100])('do not depend on frames of %i ms', (ms) => {
    const { frames } = journey(strider, 3, ms / 1000, forward(2));
    expect(sliding(frames)).toBeLessThan(0.001);
    const steady = lifts(journey(strider, 3, 1 / 120, forward(2)).frames);
    lifts(frames).forEach((times, leg) => {
      expect(Math.abs(times - (steady[leg] ?? 0))).toBeLessThanOrEqual(1);
    });
  });

  test('step round when a creature turns on the spot', () => {
    const { frames } = journey(trundler, 1, 1 / 60, (time) => ({
      ...START,
      heading: Math.PI * time,
    }));
    expect(sliding(frames)).toBeLessThan(0.001);
    for (const times of lifts(frames)) expect(times).toBeGreaterThan(0);
  });
});

describe('a creature that stops', () => {
  test('comes to rest in the pose it stands in', () => {
    for (const design of [strider, trundler]) {
      const { walking } = journey(design, 4, 1 / 60, (time) => forward(2)(Math.min(time, 2)));
      const rest = standing(design);
      walking.body().legs.forEach(({ ankle, onGround }, i) => {
        const wished = rest.legs[i]?.ankle ?? ankle;
        expect(onGround).toBe(true);
        expect(Math.hypot(ankle.x - wished.x, ankle.z - wished.z)).toBeLessThan(0.05);
      });
    }
  });

  test('still stands well after a pause of 5 seconds in which it went far away', () => {
    const walking = new Walking(strider, settings, START);
    walking.move({ x: 30, z: 40, heading: 2 }, 5);
    const rest = standing(strider);
    walking.body().legs.forEach(({ ankle }, i) => {
      expect(Math.abs(ankle.z - (rest.legs[i]?.ankle.z ?? 0))).toBeLessThan(0.05);
    });
  });
});

test('a creature without legs moves too', () => {
  const { walking } = journey(ribbon, 1, 1 / 60, forward(1));
  expect(walking.body().carriedBy).toBe('belly');
});

test('legs keep their length while they walk', () => {
  for (const design of [strider, trundler]) {
    const lengths = (body: ReturnType<typeof standing>) =>
      body.legs.flatMap(({ hip, knee, ankle }) => [
        Math.hypot(knee.x - hip.x, knee.y - hip.y, knee.z - hip.z),
        Math.hypot(ankle.x - knee.x, ankle.y - knee.y, ankle.z - knee.z),
      ]);
    const wished = lengths(standing(design));
    const walking = new Walking(design, settings, START);
    for (let i = 1; i <= 120; i++) {
      walking.move(forward(running(design))(i / 60), 1 / 60);
      lengths(walking.body()).forEach((length, leg) => {
        expect(length).toBeCloseTo(wished[leg] ?? 0, 6);
      });
    }
  }
});

test('a creature with crowded legs has every leg somewhere, however its hips are arranged', async () => {
  const isSomewhere = (design: Design) => {
    const { walking } = journey(design, 0.2, 1 / 30, forward(running(design)));
    const spots = walking.body().legs.flatMap(({ knee, ankle }) => [knee, ankle]);
    for (const { x, y, z } of spots) expect(Number.isFinite(x + y + z)).toBe(true);
  };
  await fc.assert(fc.property(crowdedLegs, isSomewhere), randomRuns(30));
});
