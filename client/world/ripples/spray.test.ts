import { describe, expect, test } from 'vitest';
import type { InWater } from './ripples.ts';
import { type Dot, Spray } from './spray.ts';

const FRAME = 1 / 60;
const LEVEL = 2;
/** Two feet, 40 cm under the surface. */
const feetAt = (z: number) => [-0.3, 0.3].map((x) => ({ x, y: LEVEL - 0.4, z }));
const swimmer: InWater = {
  ...{ x: 0, z: 0, level: LEVEL, speed: 0, width: 0.4, pushes: 0 },
  feet: feetAt(0),
};

/** Everything that was seen in every frame, of one who pushes once a second. */
function seen(seconds: number, speed: number, spray = new Spray(40)): Dot[][] {
  return Array.from({ length: Math.round(seconds / FRAME) }, (_, i) => {
    const z = i * FRAME * speed;
    spray.pass(FRAME, [{ ...swimmer, z, speed, pushes: i * FRAME, feet: feetAt(z) }]);
    return spray.dots.map((dot) => ({ ...dot }));
  });
}
const above = (dots: Dot[]) => dots.filter(({ y }) => y > LEVEL);
const under = (dots: Dot[]) => dots.filter(({ y }) => y < LEVEL);

describe('a swimmer that pushes', () => {
  test('throws up a few small drops, which soon fall back', () => {
    const frames = seen(1.95, 2);
    expect(Math.max(...frames.map((dots) => above(dots).length))).toBeGreaterThan(2);
    for (const { y, radius } of frames.flatMap(above)) {
      expect(y).toBeLessThan(LEVEL + 0.4);
      expect(radius).toBeLessThan(0.04);
    }
    expect(above(frames.at(-1) as Dot[])).toHaveLength(0);
  });

  test('has bubbles at its feet that rise and are gone at the surface', () => {
    const bubbles = seen(3, 0).map(under);
    const first = bubbles.find((dots) => dots.length > 0) as Dot[];
    for (const { x, y } of first) {
      expect(Math.abs(Math.abs(x) - 0.3)).toBeLessThan(0.1);
      expect(Math.abs(y - (LEVEL - 0.4))).toBeLessThan(0.1);
    }
    const heights = bubbles.flat().map(({ y }) => y);
    expect(Math.max(...heights)).toBeGreaterThan(LEVEL - 0.1);
  });

  test('throws up nothing while it stays in one place', () => {
    expect(seen(3, 0).flatMap(above)).toHaveLength(0);
  });
});

test('there are never more drops and bubbles than the device can draw', () => {
  const spray = new Spray(10);
  for (let i = 0; i < 200; i++)
    spray.pass(
      FRAME,
      Array.from({ length: 6 }, (_, x) => ({ ...swimmer, x, speed: 2, pushes: i * 0.2 })),
    );
  expect(spray.dots.length).toBeGreaterThan(0);
  expect(spray.dots.length).toBeLessThanOrEqual(10);
});

test('one who climbs out of the water leaves the others nothing to throw up', () => {
  const spray = new Spray(40);
  const [first, second] = [
    { ...swimmer, id: 1, pushes: 3 },
    { ...swimmer, id: 2, pushes: 8 },
  ];
  spray.pass(FRAME, [first, second]);
  spray.pass(FRAME, [second]);
  expect(spray.dots).toEqual([]);
});
