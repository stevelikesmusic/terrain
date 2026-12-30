import { Vector3 } from 'three/webgpu';
import { expect, test } from 'vitest';
import { detailsFor } from './crowd.ts';

const sight = { farTo: (at: Vector3) => at.length() };
const body = (metres: number, reach: number) => ({
  moving: { at: new Vector3(0, 0, metres), reach },
});

test('a large body is drawn finely from further away than a small one, since its corners show more', () => {
  const [small, large] = [body(11, 2), body(11, 5)];
  const details = new Map(detailsFor([small, large], sight, 'high'));
  expect(details.get(large)).toBe('high');
  expect(details.get(small)).toBe('low');
});
