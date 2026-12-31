import { describe, expect, test } from 'vitest';
import { fallenFruit } from './fallen.ts';

const spot = { x: 3, z: 4 };
const meal = { plant: 7, spot };

/** A fruit that drops from a plant with so much on it. `after` lets time pass, a frame at a time. */
function dropping(has = 3) {
  const step = fallenFruit();
  let count = has;
  const after = (seconds: number, down: typeof meal | undefined = meal, left = count) => {
    count = left;
    let now = step(0, down, () => count);
    for (let i = 0; i < seconds * 60; i++) now = step(1 / 60, down, () => count);
    return now;
  };
  const over = (seconds: number, left = count) => {
    count = left;
    let now = step(1 / 60, undefined, () => count);
    for (let i = 1; i < seconds * 60; i++) now = step(1 / 60, undefined, () => count);
    return now;
  };
  return { after, over };
}

describe('a fruit that drops', () => {
  test('falls from the plant to the ground in front of the creature, and lies there', () => {
    const { after } = dropping();
    expect(after(0)).toMatchObject({ plant: 7, spot, fell: 0, size: 1 });
    const falling = after(0.2);
    expect(falling?.fell).toBeGreaterThan(0);
    expect(falling?.fell).toBeLessThan(1);
    expect(after(1)).toMatchObject({ fell: 1, size: 1 });
  });

  test('is gone once it is eaten', () => {
    const { after, over } = dropping();
    after(3);
    expect(over(0.1, 2)).toBeUndefined();
  });

  test('left half eaten, shrinks away on the ground and grows back on its plant', () => {
    const { after, over } = dropping();
    after(1);
    const shrinking = over(0.25);
    expect(shrinking?.fell).toBe(1);
    expect(shrinking?.size).toBeLessThan(1);
    const growing = over(0.6);
    expect(growing?.fell).toBe(0);
    expect(growing?.size).toBeGreaterThan(0);
    expect(growing?.size).toBeLessThan(1);
    expect(over(1.5)).toBeUndefined();
  });

  test('that someone else has the last of is gone', () => {
    const { after, over } = dropping(1);
    after(1);
    expect(over(0.1, 0)).toBeUndefined();
  });
});
