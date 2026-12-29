import { describe, expect, it } from 'vitest';
import { cellOf, cellsInSight, wrapped } from './grass-cells.ts';
import type { View } from './plant-choice.ts';

const TILE = 40;
const CELLS = 5;
/** A screen that shows 45 degrees to each side. */
const widest = Math.cos(Math.PI / 4);
/** Tufts spread over the whole square of grass, as shares of its sides. */
const tufts = Array.from({ length: 40_000 }, (_, i) => [
  (i * 0.7548776662) % 1,
  (i * 0.5698402909) % 1,
]);

/** Looking this way round from 8 m behind the creature, which the grass is gathered about. */
function looking(angle: number, creature: { x: number; z: number }): View {
  const ahead = { x: Math.sin(angle), z: -Math.cos(angle) };
  return { x: creature.x - 8 * ahead.x, z: creature.z - 8 * ahead.z, ahead, widest };
}

const places = [
  { x: 0, z: 0 },
  { x: 13.7, z: -52.2 },
  { x: -101, z: 7 },
];
const angles = Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6);

describe('the blocks of grass that are drawn', () => {
  it('hold every tuft that is on the screen, wherever the creature is and whichever way the eye looks', () => {
    for (const creature of places)
      for (const angle of angles) {
        const view = looking(angle, creature);
        const drawn = new Set(cellsInSight(CELLS, TILE, creature, view));
        for (const [u = 0, w = 0] of tufts) {
          const { x, z } = wrapped(u, w, TILE, creature);
          const [east, south] = [x - view.x, z - view.z];
          const forward = east * view.ahead.x + south * view.ahead.z;
          if (forward >= Math.hypot(east, south) * widest)
            expect(drawn.has(cellOf(u, w, CELLS))).toBe(true);
        }
      }
  });

  it('leave out every block that lies wholly behind the eye', () => {
    let leftOut = 0;
    for (const creature of places)
      for (const angle of angles) {
        const view = looking(angle, creature);
        const drawn = cellsInSight(CELLS, TILE, creature, view);
        leftOut += CELLS * CELLS - drawn.length;
        for (const cell of drawn) {
          const ahead = tufts.some(([u = 0, w = 0]) => {
            if (cellOf(u, w, CELLS) !== cell) return false;
            const { x, z } = wrapped(u, w, TILE, creature);
            return (x - view.x) * view.ahead.x + (z - view.z) * view.ahead.z > 0;
          });
          expect(ahead).toBe(true);
        }
      }
    expect(leftOut).toBeGreaterThan(0);
  });

  it('keep each tuft where it is in the world as the creature moves past it', () => {
    const before = wrapped(0.3, 0.6, TILE, { x: 0, z: 0 });
    const after = wrapped(0.3, 0.6, TILE, { x: 2, z: -1 });
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.z).toBeCloseTo(before.z, 6);
  });

  it('are all drawn when there is only one', () => {
    expect(cellsInSight(1, TILE, { x: 3, z: 4 }, looking(1, { x: 3, z: 4 }))).toEqual([0]);
  });
});
