import { add, type Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { randomRuns } from '@terrain/shared/testing/random-runs.ts';
import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { nearest, piecesBy } from './near-body.ts';
import { cross, unit } from './point.ts';

const metres = (min: number, max: number) => fc.double({ min, max, noNaN: true });
const place = fc.record({ x: metres(-0.6, 0.6), y: metres(-0.6, 0.6), z: metres(-0.6, 0.6) });
const piece = fc
  .record({ from: place, to: place, fromRadius: metres(0.02, 0.4), toRadius: metres(0.02, 0.4) })
  .map((one): Volume => ({ ...one, of: 'trunk', tall: 1 }));
const ring = fc
  .record({ at: place, way: place, radius: metres(0.01, 0.2), tall: metres(0.6, 1.5) })
  .filter(({ way }) => Math.hypot(way.x, way.y, way.z) > 0.01)
  .map(({ way, ...one }) => {
    const ahead = unit(way);
    const side = unit(
      cross(Math.abs(ahead.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 }, ahead),
    );
    return { ...one, side, up: cross(ahead, side) };
  });

test('the pieces near a ring give each of its points the same answer as the whole body', async () => {
  let [asked, spared] = [0, 0];
  const isSame = (
    body: Volume[],
    { at, side, up, radius, tall }: Parameters<typeof piecesBy>[0],
    reach: number,
  ) => {
    const near = piecesBy({ at, side, up, radius, tall }, body, reach);
    spared += body.length - near.length;
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * 2 * Math.PI;
      const across = add(at, side, Math.cos(angle) * radius);
      const point: Point = add(across, up, Math.sin(angle) * radius * tall);
      const answer = nearest(point, body);
      // Further away, a leg takes nothing from the body.
      if (answer.away >= reach) continue;
      // From exactly the middle of a piece, no way is out. That is deep inside the body, where nobody sees it.
      if (body.some((one) => nearest(point, [one]).away === Number.POSITIVE_INFINITY)) continue;
      asked++;
      expect(nearest(point, near)).toEqual(answer);
    }
  };
  const bodies = fc.array(piece, { minLength: 1, maxLength: 14 });
  await fc.assert(fc.property(bodies, ring, metres(0.02, 0.4), isSame), randomRuns(300));
  // Otherwise it would have shown nothing.
  expect(asked).toBeGreaterThan(100);
  expect(spared).toBeGreaterThan(100);
});
