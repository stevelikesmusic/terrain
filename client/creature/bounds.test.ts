import { starter } from '@terrain/shared/design/starter.ts';
import { change, partsOf } from '@terrain/shared/testing/bodies.ts';
import { expect, test } from 'vitest';
import { bodyShape } from './body-shape.ts';
import { boundsOf } from './bounds.ts';
import { quickStanding } from './standing.ts';

test('a body reaches as far ahead as its skin does, with a snout too', () => {
  for (const style of ['round', 'long'] as const) {
    const design = change(starter, (d) => {
      for (const head of partsOf(d, 'head')) Object.assign(head, { style, length: 600 });
    });
    const { volumes } = quickStanding(design);
    const { positions } = bodyShape(design, volumes, 'low');
    const front = Math.max(...positions.filter((_, i) => i % 3 === 2));
    expect(boundsOf(volumes).front).toBeCloseTo(front, 1);
    expect(Math.abs(boundsOf(volumes).front - front)).toBeLessThan(0.02);
  }
});
