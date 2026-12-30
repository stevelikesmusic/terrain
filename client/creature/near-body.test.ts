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

type Ring = Parameters<typeof piecesBy>[0];

/** What each point of a ring is told, by the pieces near it and by the whole body. */
function compare(body: Volume[], ring: Ring, reach: number) {
  const { at, side, up, radius, tall } = ring;
  const near = piecesBy(ring, body, reach);
  const byNear: ReturnType<typeof nearest>[] = [];
  const byWhole: ReturnType<typeof nearest>[] = [];
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * 2 * Math.PI;
    const across = add(at, side, Math.cos(angle) * radius);
    const point: Point = add(across, up, Math.sin(angle) * radius * tall);
    const answer = nearest(point, body);
    // Further away, a leg takes nothing from the body.
    if (answer.away >= reach) continue;
    // From exactly the middle of a piece, no way is out. That is deep inside the body, where nobody sees it.
    if (body.some((one) => nearest(point, [one]).away === Number.POSITIVE_INFINITY)) continue;
    byNear.push(nearest(point, near));
    byWhole.push(answer);
  }
  return { byNear, byWhole };
}

test('the pieces near a ring give each of its points the same answer as the whole body', async () => {
  const bodies = fc.array(piece, { minLength: 1, maxLength: 14 });
  await fc.assert(
    fc.property(bodies, ring, metres(0.02, 0.4), (body, one, reach) => {
      const { byNear, byWhole } = compare(body, one, reach);
      expect(byNear).toEqual(byWhole);
    }),
    randomRuns(300),
  );
});

/** A piece that runs from back to front, this far to the right and up. */
const along = (x: number, y = 0): Volume => ({
  from: { x, y, z: -0.3 },
  to: { x, y, z: 0.3 },
  fromRadius: 0.05,
  toRadius: 0.05,
  of: 'trunk',
  tall: 1,
});
const upright: Ring = {
  at: { x: 0, y: 0, z: 0 },
  side: { x: 1, y: 0, z: 0 },
  up: { x: 0, y: 1, z: 0 },
  radius: 0.1,
  tall: 1,
};

test.each([
  ['one piece close by', [along(0)], [along(5), along(0, -5)]],
  ['a piece on each side, both of which matter', [along(0.2), along(-0.2)], [along(5)]],
])('of %s, only what is near is asked, at every point of the ring', (_, near, far) => {
  const body = [...far, ...near];
  expect(piecesBy(upright, body, 0.2)).toEqual(near);
  const { byNear, byWhole } = compare(body, upright, 0.2);
  expect(byWhole).toHaveLength(24);
  expect(byNear).toEqual(byWhole);
});

test('a ring further from the body than the reach has no pieces near it', () => {
  expect(piecesBy(upright, [along(5), along(0, -5)], 0.2)).toEqual([]);
});
