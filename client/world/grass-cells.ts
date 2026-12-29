import type { View } from './plant-choice.ts';

/*
 * A square of grass moves with your creature. It is cut into blocks of tufts, so that the blocks out of sight need
 * not be drawn.
 */

type Place = { x: number; z: number };

const fraction = (x: number) => x - Math.floor(x);

/** Where along one side of the square, from -0.5 to 0.5 of it, this share of the square now lies. */
const along = (share: number, around: number, tile: number) =>
  fraction(share - around / tile) - 0.5;

/** Where a tuft stands. The graphics card works this out in the same way. */
export function wrapped(u: number, w: number, tile: number, around: Place): Place {
  return {
    x: around.x + along(u, around.x, tile) * tile,
    z: around.z + along(w, around.z, tile) * tile,
  };
}

/** The block that holds the tuft with these shares of the square's sides. */
export const cellOf = (u: number, w: number, cells: number) =>
  Math.floor(w * cells) * cells + Math.floor(u * cells);

/** The middle and half the width of each piece of a block along one side, in metres from the square's middle. */
function pieces(cell: number, cells: number, around: number, tile: number) {
  const from = along(cell / cells, around, tile);
  const to = from + 1 / cells;
  // A block that lies over the square's edge is in two pieces, one at each end of it.
  const runs =
    to > 0.5
      ? [
          [from, 0.5],
          [-0.5, to - 1],
        ]
      : [[from, to]];
  return runs.map(([a = 0, b = 0]) => ({
    middle: ((a + b) / 2) * tile,
    half: ((b - a) / 2) * tile,
  }));
}

/** Whether any of a circle on the ground may be on the screen. */
function mayShow(x: number, z: number, radius: number, view: View): boolean {
  const east = x - view.x;
  const south = z - view.z;
  const away = Math.hypot(east, south);
  if (away <= radius) return true;
  const forward = (east * view.ahead.x + south * view.ahead.z) / away;
  const angle = Math.acos(Math.min(1, Math.max(-1, forward)));
  return angle - Math.asin(radius / away) <= Math.acos(view.widest);
}

/** The blocks of which some part may be on the screen. */
export function cellsInSight(cells: number, tile: number, around: Place, view: View): number[] {
  return Array.from({ length: cells * cells }, (_, i) => i).filter((i) => {
    const souths = pieces(Math.floor(i / cells), cells, around.z, tile);
    return pieces(i % cells, cells, around.x, tile).some((east) =>
      souths.some((south) =>
        mayShow(
          around.x + east.middle,
          around.z + south.middle,
          Math.hypot(east.half, south.half),
          view,
        ),
      ),
    );
  });
}
