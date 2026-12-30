import { Vector3 } from 'three/webgpu';
import { expect, test } from 'vitest';
import { detailsFor } from './crowd.ts';
import type { Detail } from './fineness.ts';

const sight = { farTo: (at: Vector3) => at.length() };
const body = (metres: number, reach = 2.4, detail?: Detail) => ({
  moving: { at: new Vector3(0, 0, metres), reach },
  ...(detail && { detail }),
});

test('a large body is drawn finely from further away than a small one, since its corners show more', () => {
  const [small, large] = [body(11, 2), body(11, 5)];
  const details = new Map(detailsFor([small, large], sight, 'high'));
  expect(details.get(large)).toBe('high');
  expect(details.get(small)).toBe('low');
});

test('a body that goes a little back and forth keeps its detail, wherever it is', () => {
  for (let metres = 2; metres < 40; metres += 0.1) {
    let detail: Detail | undefined;
    const details = Array.from({ length: 12 }, (_, i) => {
      const [now] = detailsFor([body(metres + (i % 2) * 0.3, 2.4, detail)], sight, 'high');
      detail = now?.[1];
      return detail;
    });
    // At first it may still find the one that suits it.
    expect(new Set(details.slice(2)).size, `at ${metres.toFixed(1)} m`).toBe(1);
  }
});
