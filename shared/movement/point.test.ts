import { expect, test } from 'vitest';
import { add } from './point.ts';

test('going twice as far in a direction counts it twice, in all three directions', () => {
  expect(add({ x: 1, y: 2, z: 3 }, { x: 10, y: 20, z: 30 }, 2)).toEqual({ x: 21, y: 42, z: 63 });
});
