import { starter } from '@terrain/shared/design/starter.ts';
import { ribbon } from '@terrain/shared/testing/examples.ts';
import type { BufferGeometry } from 'three/webgpu';
import { expect, test } from 'vitest';
import { BodyView } from './body-view.ts';
import { quickStanding } from './standing.ts';

test('a body that changes and then goes leaves nothing on the graphics card', () => {
  const body = new BodyView('low');
  const kept = new Set<BufferGeometry>();
  const draw = (design: typeof starter) => {
    body.draw(design, quickStanding(design).volumes);
    const { geometry } = body.object;
    kept.add(geometry);
    geometry.addEventListener('dispose', () => kept.delete(geometry));
  };
  draw(starter);
  draw(ribbon);
  expect([...kept]).toEqual([body.object.geometry]);
  body.dispose();
  expect(kept.size).toBe(0);
});
