import { describe, expect, test } from 'vitest';
import { fallenFruit } from './fallen.ts';

const spot = { x: 3, z: 4 };
const meal = { plant: 7, fruit: 1, spot };

/** A fruit that drops. `after` lets time pass, a frame at a time. `eaten` says that it is gone from then on. */
function dropping() {
  const step = fallenFruit();
  let gone = false;
  const isThere = () => !gone;
  const after = (seconds: number) => {
    let now = step(0, meal, isThere);
    for (let i = 0; i < seconds * 60; i++) now = step(1 / 60, meal, isThere);
    return now;
  };
  const over = (seconds: number, eaten = false) => {
    gone = eaten;
    let now = step(1 / 60, undefined, isThere);
    for (let i = 1; i < seconds * 60; i++) now = step(1 / 60, undefined, isThere);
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
    expect(over(0.1, true)).toBeUndefined();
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
});
