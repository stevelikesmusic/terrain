import { describe, expect, it } from 'vitest';
import { keptOfTrunk, outlineOf } from './covering.ts';

/** A creature 2 m long, 1 m wide and 1.6 m high, facing south (towards +z), seen from 7 m behind. */
const SHAPE = { back: -1, front: 1, side: 0.5, top: 1.6 };
const creature = outlineOf({ x: 0, y: 0, z: 0 }, 0, SHAPE);
const eye = { x: 0, z: -7 };
const trunk = (x: number, z: number, radius = 0.4) => ({ x, z, radius });
const kept = (x: number, z: number, outline = creature) => keptOfTrunk(eye, outline, trunk(x, z));

describe('the outline of your creature', () => {
  it('lies along the way it faces', () => {
    const long = { back: -1, front: 3, side: 0.5, top: 2 };
    const east = outlineOf({ x: 10, y: 5, z: 20 }, Math.PI / 2, long);
    expect(east.middle.x).toBeCloseTo(11);
    expect(east.middle.y).toBeCloseTo(6);
    expect(east.middle.z).toBeCloseTo(20);
    expect(east).toMatchObject({ side: 0.5, high: 1, long: 2 });
  });
});

describe('a trunk', () => {
  it('between the eye and your creature is partly see-through, and still there', () => {
    expect(kept(0, -3)).toBeGreaterThan(0.2);
    expect(kept(0, -3)).toBeLessThan(0.6);
  });

  it.each([
    ['beside your creature', 2.5, 0],
    ['behind your creature', 0, 3],
    ['off to the side of the view', 4, -3],
    ['behind the eye', 0, -12],
  ])('%s stays solid', (_, x, z) => {
    expect(kept(x, z)).toBe(1);
  });

  it('in front of a big creature is cleared where it would miss a small one', () => {
    const big = outlineOf({ x: 0, y: 0, z: 0 }, 0, { back: -2, front: 2, side: 2, top: 3 });
    expect(kept(1.5, -2)).toBe(1);
    expect(kept(1.5, -2, big)).toBeLessThan(0.6);
  });

  it('beside a long creature is cleared when it is seen from the side, not from behind', () => {
    const ribbon = { back: -3, front: 3, side: 0.3, top: 1 };
    const behind = outlineOf({ x: 0, y: 0, z: 0 }, 0, ribbon);
    const across = outlineOf({ x: 0, y: 0, z: 0 }, Math.PI / 2, ribbon);
    expect(kept(1.6, -2, behind)).toBe(1);
    expect(kept(1.6, -2, across)).toBeLessThan(0.6);
  });

  it('right in front of the eye keeps very little, so that it cannot fill the screen', () => {
    expect(kept(0.5, -6.5)).toBeLessThan(0.2);
    expect(kept(1.2, -6.8)).toBeLessThan(0.2);
  });

  it('never jumps as you walk past it', () => {
    let before = kept(-4, -3);
    for (let x = -4; x <= 4; x += 0.05) {
      const now = kept(x, -3);
      expect(Math.abs(now - before)).toBeLessThan(0.1);
      before = now;
    }
  });

  it('never jumps as it comes between you and the eye, or past the eye', () => {
    let before = kept(0.2, 3);
    for (let z = 3; z >= -10; z -= 0.05) {
      const now = kept(0.2, z);
      expect(Math.abs(now - before)).toBeLessThan(0.1);
      before = now;
    }
  });

  it('is only cleared from the eye when you have no creature', () => {
    expect(keptOfTrunk(eye, undefined, trunk(0, -3))).toBe(1);
    expect(keptOfTrunk(eye, undefined, trunk(0, -6.5))).toBeLessThan(0.2);
  });
});
