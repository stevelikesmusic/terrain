import { describe, expect, test } from 'vitest';
import { type InWater, Ripples } from './ripples.ts';

const FRAME = 1 / 60;
const body = { x: 0, z: 0, level: 0, speed: 0, width: 0.35, pushes: 0, feet: [] };

/** Swims along z at this speed, with this many pushes a second, and gives the rings that are left. */
function swum(ripples: Ripples, seconds: number, speed: number, often = 0, width = body.width) {
  let now: InWater = { ...body, speed, width };
  for (let i = 0; i < seconds / FRAME; i++) {
    now = { ...now, z: now.z + speed * FRAME, pushes: now.pushes + often * FRAME };
    ripples.pass(FRAME, [now]);
  }
  return { now, rings: ripples.rings };
}

describe('a swimmer', () => {
  test('leaves a wake behind it that opens in a V', () => {
    const { now, rings } = swum(new Ripples(60), 4, 2.5);
    expect(rings.length).toBeGreaterThan(8);
    const behind = (from: number, to: number) =>
      rings.filter(({ z }) => now.z - z >= from && now.z - z < to).map(({ radius }) => radius);
    const mean = (all: number[]) => all.reduce((sum, one) => sum + one, 0) / all.length;
    expect(mean(behind(2.5, 4))).toBeGreaterThan(mean(behind(0, 1.5)) * 1.5);
    // No ring runs ahead of the one who makes it.
    for (const { z, radius } of rings) expect(z + radius).toBeLessThan(now.z + 0.5);
  });

  test('turns its wake with it', () => {
    const ripples = new Ripples(60);
    const passed = (from: InWater, x: number, z: number) => {
      let now = from;
      for (let i = 0; i < 0.5 / FRAME; i++) {
        now = { ...now, x: now.x + x * FRAME, z: now.z + z * FRAME };
        ripples.pass(FRAME, [now]);
      }
      return now;
    };
    passed(passed({ ...body, speed: 2 }, 0, 2), 2, 0);
    expect(ripples.rings[0]?.going.z).toBeCloseTo(1);
    expect(ripples.rings.at(-1)?.going.x).toBeCloseTo(1);
  });

  test.each([
    ['stops', { speed: 0, x: 0, z: 0 }],
    ['turns round', { speed: 2.5, x: 0, z: -2.5 }],
  ])(
    'leaves no pale patches behind when it %s: its old wake is soon gone',
    (_, { speed, x, z }) => {
      const ripples = new Ripples(60);
      let { now } = swum(ripples, 3, 2.5);
      const old = new Set(ripples.rings);
      now = { ...now, speed };
      for (let i = 0; i < 1.2 / FRAME; i++) {
        now = { ...now, x: now.x + x * FRAME, z: now.z + z * FRAME };
        ripples.pass(FRAME, [now]);
      }
      const left = ripples.rings.filter((ring) => old.has(ring));
      expect(Math.max(0, ...left.map(({ strength }) => strength))).toBeLessThan(0.02);
    },
  );

  test('makes a stronger ring at each push', () => {
    const strongest = (often: number) => {
      const ripples = new Ripples(60);
      let most = 0;
      for (let i = 0; i < 180; i++) {
        const z = i * FRAME * 1.5;
        ripples.pass(FRAME, [{ ...body, z, speed: 1.5, pushes: i * FRAME * often }]);
        most = Math.max(most, ...ripples.rings.map(({ strength }) => strength));
      }
      return most;
    };
    expect(strongest(1)).toBeGreaterThan(strongest(0) * 1.5);
  });

  test('that stays in one place has slow rings around it', () => {
    const { rings } = swum(new Ripples(60), 5, 0);
    expect(rings.length).toBeGreaterThan(1);
    expect(rings.length).toBeLessThan(5);
    for (const { x, z } of rings) expect(Math.hypot(x, z)).toBeLessThan(0.01);
  });

  test('that is bigger or faster makes a stronger wake', () => {
    const all = (speed: number, width: number) =>
      swum(new Ripples(60), 4, speed, 0, width).rings.reduce(
        (sum, { strength }) => sum + strength,
        0,
      );
    expect(all(2.5, 0.7)).toBeGreaterThan(all(2.5, 0.35));
    expect(all(2.5, 0.35)).toBeGreaterThan(all(1, 0.35));
  });
});

test('the water is smooth again a few seconds after everyone has left it', () => {
  const ripples = new Ripples(60);
  swum(ripples, 4, 2.5, 2);
  for (let i = 0; i < 5 / FRAME; i++) ripples.pass(FRAME, []);
  expect(ripples.rings).toHaveLength(0);
});

test('with many swimmers, there are never more rings than the device can draw', () => {
  const ripples = new Ripples(20);
  for (let i = 0; i < 300; i++)
    ripples.pass(
      FRAME,
      Array.from({ length: 8 }, (_, n) => ({ ...body, x: n * 3, z: i * 0.04, speed: 2.4 })),
    );
  expect(ripples.rings.length).toBeLessThanOrEqual(20);
});

test('when another climbs out of the water, the wake of the one who swims on stays as it was', () => {
  const wakeOf = (friend: boolean) => {
    const ripples = new Ripples(200);
    for (let i = 0; i < 4 / FRAME; i++) {
      const at = (x: number, id: number) => ({ ...body, id, x, z: i * FRAME * 2.5, speed: 2.5 });
      ripples.pass(FRAME, [...(friend && i < 3.5 / FRAME ? [at(20, 1)] : []), at(0, 2)]);
    }
    return ripples.rings.filter(({ x }) => x === 0).map(({ z, strength }) => ({ z, strength }));
  };
  expect(wakeOf(true)).toEqual(wakeOf(false));
});
